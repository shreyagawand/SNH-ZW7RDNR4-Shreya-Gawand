import { route, type IdCtx } from "@/lib/api";
import { HttpError } from "@/engine/types";
import { adminClient } from "@/lib/supabase";

export const GET = (_: Request, { params }: IdCtx) => route(async (u) => {
  const { id } = await params;
  const { data: wf } = await u.db.from("workflows").select("id").eq("id", id).maybeSingle();
  if (!wf) throw new HttpError(404, "NOT_FOUND", "Workflow not found.");
  return { valid: (await adminClient().rpc("verify_audit_chain", { wf: id })).data === true };
});
