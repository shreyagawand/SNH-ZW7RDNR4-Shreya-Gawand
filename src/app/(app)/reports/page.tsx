import Link from "next/link";
import { Card, Empty, PageHeader, btnPrimary } from "@/components/ui";
import { listReports } from "@/host/queries";
import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { requireUser } from "@/lib/page";

export default async function Reports() {
  const u = await requireUser(), rows = await listReports(u.db);
  return (
    <>
      <PageHeader title="Reports" sub="Saved reports. Create one by hand, or just ask for it above.">
        {u.permissions.includes("reports:create") && <Link href="/reports/new" className={btnPrimary}>New report</Link>}
      </PageHeader>
      {!rows.length ? <Empty>No reports yet.</Empty> : (
        <Card className="divide-y divide-slate-100 p-0">{rows.map((r) => <Link key={r.id} href={`/reports/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50"><span className="font-medium">{r.title}</span><span className="text-xs text-slate-600">{fmtDateTime(r.created_at, env.tz)}</span></Link>)}</Card>
      )}
    </>
  );
}
