import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { audit } from "../engine/audit";
import { runWorkflow, resetStepForRetry } from "../engine/executor";
import { plan } from "../engine/planner";
import { evaluate, inputHash } from "../engine/policy";
import { HttpError, type ErrorCode, type ToolCtx } from "../engine/types";
import { env } from "../lib/env";
import { adminClient } from "../lib/supabase";
import { interpret } from "../llm";
import { GoalSchema, type Goal } from "./goal";
import { instantiate } from "./instantiate";
import { listProducts } from "./queries";
import { applyAnswer, paymentFromRoute, resolveGoal, type Clarification } from "./resolve";
import { registry } from "./tools";

export type Actor = { id: string; db: SupabaseClient };
export const PlanBody = z.object({
  prompt: z.string().trim().min(1, "Please describe what you want to do.").max(500, "Please keep the request under 500 characters."),
  uiContext: z.object({ route: z.string().max(200) }).partial().optional(),
  idempotencyKey: z.string().uuid(),
}).strict();

const admin = () => adminClient();
async function load(id: string) {
  const { data: workflow } = await admin().from("workflows").select("*").eq("id", id).single();
  const { data: steps } = await admin().from("workflow_steps").select("*").eq("workflow_id", id).order("idx");
  return { workflow, steps: steps ?? [] };
}
async function owned(actor: Actor, id: string) {
  const { data } = await admin().from("workflows").select("*").eq("id", id).eq("user_id", actor.id).maybeSingle();
  if (!data) throw new HttpError(404, "NOT_FOUND", "Workflow not found.");
  return data;
}
const setWf = (id: string, patch: Record<string, unknown>) => admin().from("workflows").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);

export async function planWorkflow(actor: Actor, body: z.infer<typeof PlanBody>) {
  const { data: existing } = await admin().from("workflows").select("id").eq("user_id", actor.id).eq("idempotency_key", body.idempotencyKey).maybeSingle();
  if (existing) return load(existing.id);

  const route = body.uiContext?.route?.startsWith("/") ? body.uiContext.route : "/";
  const { data: wf, error } = await admin().from("workflows").insert({ user_id: actor.id, prompt: body.prompt, ui_context: { route }, status: "DRAFT", idempotency_key: body.idempotencyKey }).select("id").single();
  if (error || !wf) throw new Error(error?.message ?? "workflow insert failed");
  await audit(admin(), { workflowId: wf.id, actorId: actor.id, type: "workflow.created", message: "Request received.", metadata: { prompt: body.prompt, route } });

  const products = await listProducts(actor.db);
  const it = await interpret(body.prompt, { now: new Date(), tz: env.tz, productNames: products.map((p) => p.name), route, selectedPayment: paymentFromRoute(route) });
  await audit(admin(), { workflowId: wf.id, actorId: actor.id, type: "intent.interpreted", message: `Interpreted by ${it.provider} as "${it.goal.kind}".`, metadata: { provider: it.provider, model: it.model, latencyMs: it.latencyMs, attempts: it.attempts, goal: it.goal } });
  await setWf(wf.id, { goal: it.goal, provider: it.provider });
  await continuePlan(actor, wf.id, it.goal, route);
  return load(wf.id);
}

async function fail(id: string, actor: Actor, code: ErrorCode, message: string, type = "intent.rejected") {
  await setWf(id, { status: "FAILED", error_code: code, error_message: message, completed_at: new Date().toISOString() });
  await audit(admin(), { workflowId: id, actorId: actor.id, type, message: `${code}: ${message}` });
}

/** goal → resolved spec → minimum-cost plan → per-step policy → persisted steps. */
async function continuePlan(actor: Actor, id: string, goal: Goal, route: string) {
  const res = await resolveGoal(goal, { db: actor.db, now: new Date(), tz: env.tz, route });
  if (res.type === "fail") return fail(id, actor, res.code, res.message, res.source === "ui_context" ? "ui_context.rejected" : "intent.rejected");
  if (res.type === "clarify") {
    const { data: wf } = await admin().from("workflows").select("clarification_rounds").eq("id", id).single();
    if ((wf?.clarification_rounds ?? 0) >= 2) return fail(id, actor, "UNSUPPORTED_INTENT", "I still could not identify what you meant after two questions. Please rephrase the request.");
    await setWf(id, { status: "AWAITING_CLARIFICATION", clarification: res.clarification, goal });
    return audit(admin(), { workflowId: id, actorId: actor.id, type: "clarification.requested", message: res.clarification.question, metadata: { options: res.clarification.options.length } });
  }

  const inst = instantiate(res.spec, route);
  const agent = plan(inst.initial, inst.targets, inst.agent);
  if (!agent) return fail(id, actor, "INTERNAL", "No valid plan exists for this goal.", "plan.failed");
  const manual = inst.human.length ? plan(inst.humanInitial, inst.humanTargets, inst.human) : null;

  const ctx: ToolCtx = { db: actor.db, userId: actor.id, workflowId: id, attempt: 1, fault: "off", tz: env.tz, depOutputs: {} };
  const { data: me } = await actor.db.from("profiles").select("role").eq("id", actor.id).single();
  const rolePerms = new Set((await actor.db.from("role_permissions").select("permission").eq("role", me?.role)).data?.map((r) => r.permission) ?? []);

  const rows = [];
  for (const [idx, st] of agent.steps.entries()) {
    const tool = registry[st.action.tool];
    const input = tool.schema.parse(st.action.input);
    const scope = tool.estimate ? await tool.estimate(input, ctx).catch(() => undefined) : undefined;
    const policy = evaluate(tool, input, rolePerms, scope);
    rows.push({ workflow_id: id, idx, tool: tool.name, description: st.action.label, input, deps: st.deps, required_permission: typeof tool.permission === "function" ? tool.permission(input) : tool.permission, status: policy.decision === "deny" ? "BLOCKED" : "PENDING", policy, error_code: policy.decision === "deny" ? "PERMISSION_DENIED" : null, error_message: policy.decision === "deny" ? policy.reason : null });
  }
  const { error } = await admin().from("workflow_steps").insert(rows);
  if (error) throw new Error(error.message);
  const blocked = rows.find((r) => r.status === "BLOCKED");
  for (const r of rows) await audit(admin(), { workflowId: id, actorId: actor.id, type: "policy.decision", message: `Step ${r.idx + 1} ${r.tool}: ${r.policy.decision.toUpperCase()}: ${r.policy.reason}`, metadata: { tool: r.tool, decision: r.policy.decision, scope: r.policy.scope, inputHash: inputHash(r.input).slice(0, 12) } });
  const meta = { agentSteps: rows.length, manualClicks: manual ? manual.cost : null, manualPath: manual?.steps.map((s) => `${s.action.label}${s.action.cost ? ` (${s.action.cost})` : ""}`) ?? [], promptInteractions: 1, assumed: res.assumed, interpretation: res.interpretation };
  await setWf(id, { status: blocked ? "BLOCKED" : "PLANNED", plan_meta: meta, clarification: null, error_code: blocked ? "PERMISSION_DENIED" : null, error_message: blocked ? `Step ${blocked.idx + 1} (${blocked.tool}): ${blocked.error_message}` : null });
  await audit(admin(), { workflowId: id, actorId: actor.id, type: "plan.created", message: `Plan: ${rows.map((r) => r.tool).join(" → ")}${blocked ? " (BLOCKED by policy)" : ""}.`, metadata: { ...meta, tools: rows.map((r) => r.tool) } });
}

export async function clarifyWorkflow(actor: Actor, id: string, answer: string[]) {
  const wf = await owned(actor, id);
  if (wf.status !== "AWAITING_CLARIFICATION" || !wf.clarification) throw new HttpError(409, "CONFLICT", "This workflow is not waiting for clarification.");
  let goal: Goal;
  try { goal = applyAnswer(GoalSchema.parse(wf.goal), wf.clarification as Clarification, answer); }
  catch (e) { throw new HttpError(400, "VALIDATION_FAILED", (e as Error).message); }
  await setWf(id, { clarification_rounds: wf.clarification_rounds + 1, goal });
  await audit(admin(), { workflowId: id, actorId: actor.id, type: "clarification.answered", message: `Answered: ${answer.join(", ")}`, metadata: { answer } });
  await continuePlan(actor, id, goal, wf.ui_context?.route ?? "/");
  return load(id);
}

export async function executeWorkflow(actor: Actor, id: string, opts: { retryStepId?: string } = {}) {
  const from = opts.retryStepId ? ["PARTIALLY_COMPLETED", "FAILED"] : undefined;
  if (opts.retryStepId) { await owned(actor, id); await resetStepForRetry(admin(), registry, id, opts.retryStepId); }
  await runWorkflow({ admin: admin(), db: actor.db, userId: actor.id, workflowId: id, tools: registry, tz: env.tz, from });
  return load(id);
}

export async function cancelWorkflow(actor: Actor, id: string) {
  const wf = await owned(actor, id);
  if (!["PLANNED", "AWAITING_APPROVAL", "AWAITING_CLARIFICATION"].includes(wf.status)) throw new HttpError(409, "CONFLICT", `Cannot cancel a ${wf.status} workflow.`);
  await admin().from("approvals").update({ status: "void", resolved_at: new Date().toISOString() }).eq("workflow_id", id).eq("status", "pending");
  await setWf(id, { status: "CANCELLED", completed_at: new Date().toISOString() });
  await audit(admin(), { workflowId: id, actorId: actor.id, type: "workflow.status", message: "Workflow CANCELLED by the requester.", metadata: { status: "CANCELLED" } });
  return load(id);
}
