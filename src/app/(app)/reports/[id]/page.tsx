import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/ReportView";
import { CreatedBy, PageHeader, btnGhost } from "@/components/ui";
import { getReport } from "@/host/queries";
import { requireUser, type SP } from "@/lib/page";

export default async function Report({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const [{ id }, sp, u] = await Promise.all([params, searchParams, requireUser()]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const r = await getReport(u.db, id);
  if (!r) notFound();
  const can = u.permissions.includes("reports:export");
  return (
    <>
      <CreatedBy wf={sp.wf} />
      <PageHeader title={r.title} sub={`Saved ${new Date(r.created_at).toLocaleString()}${r.workflow_id ? "" : " · created manually"}`}>
        <div className="flex gap-2" aria-label="Export">{(["csv", "json", "md"] as const).map((f) => can
          ? <a key={f} className={btnGhost} href={`/api/reports/${r.id}/export?format=${f}`} download>Export {f.toUpperCase()}</a>
          : <span key={f} className={`${btnGhost} opacity-50`} title="Requires the reports:export permission" aria-disabled>Export {f.toUpperCase()}</span>)}</div>
      </PageHeader>
      <ReportView c={r.content} />
      <p className="mt-4 text-sm"><Link className="text-indigo-900 underline" href="/reports">← All reports</Link>{r.workflow_id && <> · <Link className="text-indigo-900 underline" href={`/workflows/${r.workflow_id}`}>Workflow that created it</Link></>}</p>
    </>
  );
}
