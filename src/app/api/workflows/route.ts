import { route } from "@/lib/api";

const PAGE = 25;
export const GET = (req: Request) => route(async (u) => {
  const sp = new URL(req.url).searchParams, page = Math.max(1, Number(sp.get("page")) || 1);
  let q = u.db.from("workflows").select("id,prompt,status,provider,created_at,completed_at,plan_meta,error_message,user_id", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (!(sp.get("scope") === "all" && u.permissions.includes("audit:read_all"))) q = q.eq("user_id", u.id);
  const { data, count } = await q;
  return { workflows: data ?? [], page, pageSize: PAGE, total: count ?? 0 };
});
