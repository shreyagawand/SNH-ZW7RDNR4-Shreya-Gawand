import { need, route } from "@/lib/api";

export const GET = () => route(async (u) => {
  need(u, "approvals:decide");
  const { data } = await u.db.from("approvals").select("id,workflow_id,step_id,requested_by,scope,reason,created_at,workflows(prompt),workflow_steps(tool,description)").eq("status", "pending").order("created_at");
  return { approvals: data ?? [] };
});
