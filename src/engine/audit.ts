import type { SupabaseClient } from "@supabase/supabase-js";

const SECRET = /(token|password|secret|api[-_]?key|authorization|cookie)/i;
/** Drops secret-looking keys and truncates long strings before anything reaches the audit trail. */
export function sanitize(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return v.length > 2000 ? v.slice(0, 2000) + "…" : v;
  if (Array.isArray(v)) return depth > 4 ? [] : v.slice(0, 50).map((x) => sanitize(x, depth + 1));
  if (v && typeof v === "object") {
    return depth > 4 ? {} : Object.fromEntries(Object.entries(v).filter(([k]) => !SECRET.test(k)).map(([k, x]) => [k, sanitize(x, depth + 1)]));
  }
  return v;
}

export type AuditInput = { workflowId?: string | null; stepId?: string | null; actorId?: string | null; type: string; message: string; metadata?: Record<string, unknown> };

/** Append-only; the hash chain is computed by a database trigger. Failure to audit fails the operation. */
export async function audit(admin: SupabaseClient, e: AuditInput): Promise<void> {
  const { error } = await admin.from("audit_events").insert({
    workflow_id: e.workflowId ?? null, step_id: e.stepId ?? null, actor_id: e.actorId ?? null,
    event_type: e.type, message: e.message, metadata: sanitize(e.metadata ?? {}),
  });
  if (error) throw new Error(`audit write failed: ${error.message}`);
}
