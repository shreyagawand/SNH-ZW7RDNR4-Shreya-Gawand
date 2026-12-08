import { route, type IdCtx } from "@/lib/api";
import { HttpError } from "@/engine/types";

// Reads go through the user's own client: RLS decides whether the workflow is visible.
export const GET = (_: Request, { params }: IdCtx) => route(async (u) => {
  const { id } = await params;
  const { data: workflow } = await u.db.from("workflows").select("*").eq("id", id).maybeSingle();
  if (!workflow) throw new HttpError(404, "NOT_FOUND", "Workflow not found.");
  const [{ data: steps }, { data: approvals }] = await Promise.all([
    u.db.from("workflow_steps").select("*").eq("workflow_id", id).order("idx"),
    u.db.from("approvals").select("*").eq("workflow_id", id).order("created_at"),
  ]);
  return { workflow, steps: steps ?? [], approvals: approvals ?? [] };
});
