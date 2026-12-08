import { HttpError } from "@/engine/types";
import { audit } from "@/engine/audit";
import { currentUser } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase";
import { getReport } from "@/host/queries";
import { FORMATS, type Format } from "@/host/report";
import type { IdCtx } from "@/lib/api";

export async function GET(req: Request, { params }: IdCtx) {
  const u = await currentUser();
  if (!u) return Response.json({ error: { code: "UNAUTHENTICATED", message: "Please sign in." } }, { status: 401 });
  if (!u.permissions.includes("reports:export")) return Response.json({ error: { code: "PERMISSION_DENIED", message: 'Requires permission "reports:export".' } }, { status: 403 });
  const f = new URL(req.url).searchParams.get("format") ?? "csv";
  if (!(f in FORMATS)) return Response.json({ error: { code: "VALIDATION_FAILED", message: "format must be csv, json or md" } }, { status: 400 });
  try {
    const r = await getReport(u.db, (await params).id);
    if (!r) throw new HttpError(404, "NOT_FOUND", "Report not found.");
    await audit(adminClient(), { workflowId: r.workflow_id, actorId: u.id, type: "report.exported", message: `Report exported as ${f.toUpperCase()}.`, metadata: { reportId: r.id, format: f } });
    const name = r.title.replace(/[^\w.-]+/g, "_").slice(0, 80);
    return new Response(FORMATS[f as Format].render(r.content), { headers: { "content-type": `${FORMATS[f as Format].mime}; charset=utf-8`, "content-disposition": `attachment; filename="${name}.${f}"` } });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    console.error(e); return Response.json({ error: { code: "INTERNAL", message: "Export failed." } }, { status: 500 });
  }
}
