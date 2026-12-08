import { z } from "zod";
import { body, need, route, type IdCtx } from "@/lib/api";
import { decide } from "@/engine/approvals";
import { adminClient } from "@/lib/supabase";

export const POST = (req: Request, { params }: IdCtx) => route(async (u) => {
  need(u, "approvals:decide");
  const { reason } = await body(req, z.object({ reason: z.string().max(200).optional() }).strict());
  const { id } = await params;
  await decide(adminClient(), u.db, u.id, id, "approved", reason);
  return { ok: true };
});
