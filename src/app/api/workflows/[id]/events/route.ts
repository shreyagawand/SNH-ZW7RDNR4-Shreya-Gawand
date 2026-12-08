import { route, type IdCtx } from "@/lib/api";
import { HttpError } from "@/engine/types";
import { adminClient } from "@/lib/supabase";

export const GET = (req: Request, { params }: IdCtx) => route(async (u) => {
  const { id } = await params;
  const { data: wf } = await u.db.from("workflows").select("id").eq("id", id).maybeSingle();
  if (!wf) throw new HttpError(404, "NOT_FOUND", "Workflow not found.");
  const page = Math.max(1, Number(new URL(req.url).searchParams.get("page")) || 1);
  const { data: events, count } = await u.db.from("audit_events").select("id,step_id,actor_id,event_type,message,metadata,created_at,hash", { count: "exact" }).eq("workflow_id", id).order("id").range((page - 1) * 200, page * 200 - 1);
  const { data: valid } = await adminClient().rpc("verify_audit_chain", { wf: id });
  return { events: events ?? [], total: count ?? 0, chainValid: valid === true };
});
