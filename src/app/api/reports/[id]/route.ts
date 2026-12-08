import { route, type IdCtx } from "@/lib/api";
import { HttpError } from "@/engine/types";
import { getReport } from "@/host/queries";

export const GET = (_: Request, { params }: IdCtx) => route(async (u) => {
  const r = await getReport(u.db, (await params).id);
  if (!r) throw new HttpError(404, "NOT_FOUND", "Report not found.");
  return r;
});
