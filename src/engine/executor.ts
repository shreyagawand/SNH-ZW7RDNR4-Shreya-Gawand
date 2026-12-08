import type { Json } from "../lib/json.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "./audit";
import { evaluate, inputHash, loadPermissions, requiredPermission } from "./policy";
import { statusFromSteps } from "./state";
import { HttpError, ToolError, type FaultMode, type Registry, type StepRow, type ToolCtx, type WorkflowRow } from "./types";

const STEP_TIMEOUT_MS = 15_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function classify(e: unknown): ToolError {
  if (e instanceof ToolError) return e;
  const x = e as { code?: string; message?: string; name?: string };
  if (x?.name === "ZodError") return new ToolError("VALIDATION_FAILED", "Input failed schema validation.");
  if (x?.code === "42501") return new ToolError("PERMISSION_DENIED", "Database refused the operation (row-level security).");
  if (/fetch failed|ECONNRESET|ETIMEDOUT/i.test(x?.message ?? "")) return new ToolError("STORAGE_UNAVAILABLE", "Data store unreachable.");
  return new ToolError("INTERNAL", String(x?.message ?? "Unexpected error").slice(0, 300));
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, rej) => (t = setTimeout(() => rej(new ToolError("TIMEOUT", `Step exceeded ${ms / 1000}s.`)), ms)))]).finally(() => clearTimeout(t));
}

export async function faultMode(admin: SupabaseClient): Promise<FaultMode> {
  const { data } = await admin.from("app_settings").select("value").eq("key", "fault_mode").single();
  return (data?.value as FaultMode) ?? "off";
}

type Run = { admin: SupabaseClient; db: SupabaseClient; userId: string; workflowId: string; tools: Registry; tz: string; from?: string[] };

/**
 * Executes a workflow's steps in order. Persists every transition, re-checks permission and scope
 * immediately before each step, verifies each outcome, and never reports success without it.
 * Spec: docs/system-design.md §5.
 */
export async function runWorkflow(r: Run): Promise<void> {
  const { admin, db, userId, workflowId, tools, tz } = r;
  const { data: wf } = await admin.from("workflows").select("*").eq("id", workflowId).eq("user_id", userId).maybeSingle<WorkflowRow>();
  if (!wf) throw new HttpError(404, "NOT_FOUND", "Workflow not found.");
  if (!(r.from ?? ["PLANNED", "AWAITING_APPROVAL"]).includes(wf.status)) throw new HttpError(409, "CONFLICT", `Workflow is ${wf.status}; it cannot be executed now.`);
  const { data: claimed } = await admin.from("workflows")
    .update({ status: "RUNNING", started_at: wf.started_at ?? new Date().toISOString(), completed_at: null, error_code: null, error_message: null, updated_at: new Date().toISOString() })
    .eq("id", workflowId).eq("status", wf.status).select("id");
  if (!claimed?.length) throw new HttpError(409, "CONFLICT", "Workflow is already running.");
  await audit(admin, { workflowId, actorId: userId, type: "workflow.running", message: `Execution started (from ${wf.status}).` });

  const fault = await faultMode(admin);
  const { data: rows } = await admin.from("workflow_steps").select("*").eq("workflow_id", workflowId).order("idx");
  const steps = (rows ?? []) as StepRow[];
  const outputs = new Map<number, Json>();
  steps.forEach((s) => s.status === "VERIFIED" && outputs.set(s.idx, s.output));

  const setStep = async (s: StepRow, patch: Partial<StepRow> & Record<string, unknown>) => {
    Object.assign(s, patch);
    const { error } = await admin.from("workflow_steps").update(patch).eq("id", s.id);
    if (error) throw new Error(`step update failed: ${error.message}`);
  };

  try {
    for (const s of steps) {
      if (s.status === "VERIFIED") continue;
      if (!["PENDING", "AWAITING_APPROVAL"].includes(s.status)) continue;
      const tool = tools[s.tool];
      const meta = { stepId: s.id, workflowId, actorId: userId };
      const failedDep = s.deps.find((d) => steps[d].status !== "VERIFIED");
      if (failedDep !== undefined) {
        await setStep(s, { status: "SKIPPED", error_code: null, error_message: `Skipped: step ${failedDep + 1} did not complete.` });
        await audit(admin, { ...meta, type: "step.skipped", message: `Step ${s.idx + 1} (${s.tool}) skipped because step ${failedDep + 1} did not complete.` });
        continue;
      }
      if (!tool) { await setStep(s, { status: "FAILED", error_code: "INTERNAL", error_message: "Unknown tool." }); continue; }

      const depOutputs: Record<string, Json> = {};
      s.deps.forEach((d) => (depOutputs[steps[d].tool] = outputs.get(d)));
      const ctx = (attempt: number): ToolCtx => ({ db, userId, workflowId, attempt, fault, tz, depOutputs });

      // ---- authorization, re-checked immediately before execution ----
      let input: unknown;
      try { input = tool.schema.parse(s.input); } catch (e) {
        const err = classify(e);
        await setStep(s, { status: "FAILED", error_code: err.code, error_message: err.message });
        await audit(admin, { ...meta, type: "step.failed", message: `Step ${s.idx + 1} input invalid.`, metadata: { code: err.code } });
        continue;
      }
      const perms = await loadPermissions(admin, userId);
      let scope: { count: number } | undefined;
      if (tool.estimate) { try { scope = await tool.estimate(input, ctx(1)); } catch (e) { scope = undefined; await audit(admin, { ...meta, type: "step.estimate_failed", message: classify(e).message }); } }
      const policy = evaluate(tool, input, perms, scope);
      await audit(admin, { ...meta, type: "policy.decision", message: `${policy.decision.toUpperCase()}: ${policy.reason}`, metadata: { tool: s.tool, decision: policy.decision, permission: requiredPermission(tool, input), scope } });
      await setStep(s, { policy });
      if (policy.decision === "deny") {
        await setStep(s, { status: "BLOCKED", error_code: "PERMISSION_DENIED", error_message: policy.reason });
        await audit(admin, { ...meta, type: "step.blocked", message: `Step ${s.idx + 1} blocked: ${policy.reason}` });
        continue;
      }
      if (policy.decision === "approval") {
        const hash = inputHash(input);
        const { data: apps } = await admin.from("approvals").select("*").eq("step_id", s.id).in("status", ["approved", "pending"]).order("created_at", { ascending: false });
        const matches = (a: Json) => a.input_hash === hash && a.scope?.count === scope?.count;
        for (const a of (apps ?? []).filter((a) => !matches(a))) { // stale: input or scope changed since it was requested/approved
          await admin.from("approvals").update({ status: "void", resolved_at: new Date().toISOString() }).eq("id", a.id);
          await audit(admin, { ...meta, type: "approval.void", message: `Approval voided: scope changed from ${a.scope?.count} to ${scope?.count} record(s).`, metadata: { code: "SCOPE_CHANGED" } });
        }
        const approved = (apps ?? []).find((a) => a.status === "approved" && matches(a));
        if (!approved) {
          if (!(apps ?? []).some((a) => a.status === "pending" && matches(a))) {
            await admin.from("approvals").insert({ workflow_id: workflowId, step_id: s.id, requested_by: userId, input_hash: hash, scope: scope ?? {}, reason: policy.reason });
            await audit(admin, { ...meta, type: "approval.requested", message: `Approval requested for step ${s.idx + 1} (${s.tool}), ${scope?.count ?? 0} record(s).` });
          }
          await setStep(s, { status: "AWAITING_APPROVAL" });
          break; // resumes when the requester continues after approval
        }
        await audit(admin, { ...meta, type: "approval.used", message: `Approved by ${approved.decided_by}; executing step ${s.idx + 1}.` });
      }

      // ---- execute with bounded retry ----
      let out: Json, err: ToolError | undefined;
      for (let tries = 1; ; tries++) {
        const attempt = s.attempt_count + 1;
        await setStep(s, { status: "RUNNING", attempt_count: attempt, started_at: new Date().toISOString(), error_code: null, error_message: null });
        await audit(admin, { ...meta, type: "step.started", message: `Step ${s.idx + 1} ${s.tool} started (attempt ${attempt}).`, metadata: { attempt } });
        try { out = await withTimeout(tool.run(input, ctx(attempt)), STEP_TIMEOUT_MS); err = undefined; break; }
        catch (e) {
          err = classify(e);
          await audit(admin, { ...meta, type: "step.failed", message: `Step ${s.idx + 1} failed: ${err.message}`, metadata: { code: err.code, attempt, retryable: err.retryable } });
          if (err.retryable && tool.retry !== "never" && tries < 2) { await audit(admin, { ...meta, type: "step.retry", message: `Retrying step ${s.idx + 1} (safe: ${tool.retry}).` }); await sleep(300); continue; }
          break;
        }
      }
      if (err) { await setStep(s, { status: "FAILED", error_code: err.code, error_message: err.message, completed_at: new Date().toISOString() }); continue; }

      await setStep(s, { status: "EXECUTED", output: out });
      let v: "verified" | "failed" | "uncertain";
      try { v = await tool.verify(out, input, ctx(s.attempt_count)); } catch { v = "uncertain"; }
      const done = new Date().toISOString();
      if (v === "verified") {
        outputs.set(s.idx, out);
        await setStep(s, { status: "VERIFIED", completed_at: done });
        await audit(admin, { ...meta, type: "step.verified", message: `Step ${s.idx + 1} ${s.tool} verified. ${tool.summarize?.(out) ?? ""}`.trim() });
      } else if (v === "failed") {
        await setStep(s, { status: "FAILED", error_code: "VERIFICATION_FAILED", error_message: "Read-back did not match the reported result.", completed_at: done });
        await audit(admin, { ...meta, type: "step.verification_failed", message: `Step ${s.idx + 1} verification failed.` });
      } else {
        await setStep(s, { status: "UNCERTAIN", error_code: "VERIFICATION_FAILED", error_message: "Could not verify the result.", completed_at: done });
        await audit(admin, { ...meta, type: "step.uncertain", message: `Step ${s.idx + 1} could not be verified.` });
      }
    }
  } finally {
    const status = statusFromSteps(steps);
    const bad = steps.find((s) => ["FAILED", "BLOCKED", "UNCERTAIN"].includes(s.status));
    await admin.from("workflows").update({
      status, updated_at: new Date().toISOString(),
      completed_at: ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED"].includes(status) ? new Date().toISOString() : null,
      error_code: bad?.error_code ?? null, error_message: bad ? `Step ${bad.idx + 1} (${bad.tool}): ${bad.error_message}` : null,
    }).eq("id", workflowId);
    await audit(admin, { workflowId, actorId: userId, type: "workflow.status", message: `Workflow ${status}.`, metadata: { status, verified: steps.filter((s) => s.status === "VERIFIED").length, total: steps.length } });
  }
}

/** Resets one failed step (and its skipped dependents) so the run can resume; only for retry-safe tools. */
export async function resetStepForRetry(admin: SupabaseClient, tools: Registry, workflowId: string, stepId: string): Promise<void> {
  const { data: rows } = await admin.from("workflow_steps").select("*").eq("workflow_id", workflowId).order("idx");
  const steps = (rows ?? []) as StepRow[];
  const s = steps.find((x) => x.id === stepId);
  if (!s) throw new HttpError(404, "NOT_FOUND", "Step not found.");
  if (s.status !== "FAILED" && s.status !== "UNCERTAIN") throw new HttpError(409, "CONFLICT", "Only failed steps can be retried.");
  if (tools[s.tool]?.retry === "never") throw new HttpError(409, "CONFLICT", `${s.tool} is not safe to retry; create a new request.`);
  const reset = new Set([s.idx]);
  for (const x of steps) if (x.status === "SKIPPED" && x.deps.some((d) => reset.has(d))) reset.add(x.idx);
  await admin.from("workflow_steps").update({ status: "PENDING", error_code: null, error_message: null }).eq("workflow_id", workflowId).in("idx", [...reset]);
  await audit(admin, { workflowId, stepId, type: "step.retry_requested", message: `Manual retry of step ${s.idx + 1} (${s.tool}).` });
}
