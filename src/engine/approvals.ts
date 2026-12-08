import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "./audit";
import { HttpError } from "./types";

/**
 * Records an approver's decision through the approver's own client so RLS enforces
 * (approvals:decide, approver ≠ requester, status = pending). Spec: docs/api-spec.md.
 */
export async function decide(admin: SupabaseClient, db: SupabaseClient, approverId: string, workflowId: string, decision: "approved" | "rejected", reason?: string) {
  const { data: pend } = await db.from("approvals").select("*").eq("workflow_id", workflowId).eq("status", "pending").limit(1);
  const a = pend?.[0];
  if (!a) throw new HttpError(404, "NOT_FOUND", "No pending approval for this workflow.");
  if (a.requested_by === approverId) throw new HttpError(403, "PERMISSION_DENIED", "You cannot approve your own request.");
  const { data: upd, error } = await db.from("approvals")
    .update({ status: decision, decided_by: approverId, reason: reason ?? null, resolved_at: new Date().toISOString() })
    .eq("id", a.id).eq("status", "pending").select("id");
  if (error || !upd?.length) throw new HttpError(403, "PERMISSION_DENIED", "You are not allowed to decide this approval.");
  await audit(admin, { workflowId, stepId: a.step_id, actorId: approverId, type: `approval.${decision}`, message: `Approval ${decision}${reason ? `: ${reason}` : "."}`, metadata: { scope: a.scope } });
  if (decision === "rejected") {
    await admin.from("workflow_steps").update({ status: "BLOCKED", error_code: "PERMISSION_DENIED", error_message: "Rejected by approver." }).eq("id", a.step_id);
    await admin.from("workflows").update({ status: "REJECTED", completed_at: new Date().toISOString(), error_code: "PERMISSION_DENIED", error_message: "Rejected by approver.", updated_at: new Date().toISOString() }).eq("id", workflowId);
    await audit(admin, { workflowId, actorId: approverId, type: "workflow.status", message: "Workflow REJECTED.", metadata: { status: "REJECTED" } });
  }
}
