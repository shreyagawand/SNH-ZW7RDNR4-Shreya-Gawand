import Link from "next/link";
import { Empty, PageHeader, StatusBadge, btnGhost } from "@/components/ui";
import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { qs, requireUser, type SP } from "@/lib/page";

export default async function History({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams, u = await requireUser(), page = Math.max(1, Number(sp.page) || 1), all = sp.scope === "all" && u.permissions.includes("audit:read_all");
  let q = u.db.from("workflows").select("id,prompt,status,created_at,completed_at,started_at,plan_meta,error_message", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * 25, page * 25 - 1);
  if (!all) q = q.eq("user_id", u.id);
  const { data, count } = await q; // an out-of-range page errors (PGRST103) → data null → shown as empty
  const pages = Math.max(1, Math.ceil((count ?? 0) / 25));
  return (
    <>
      <PageHeader title="Workflow history" sub={all ? "All users (auditor view)" : "Your requests and what AccessFlow did"}>
        {u.permissions.includes("audit:read_all") && <Link className={btnGhost} href={`/workflows${all ? "" : "?scope=all"}`}>{all ? "Show mine" : "Show everyone's"}</Link>}
      </PageHeader>
      {!data?.length ? <Empty>No workflows yet. Describe a goal in the bar above.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface"><table className="w-full text-left text-sm"><caption className="sr-only">Workflows</caption>
          <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{["Request", "Status", "Steps", "Duration", "Created"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{data.map((w) => (
            <tr key={w.id}><td className="max-w-md px-3 py-2"><Link href={`/workflows/${w.id}`} className="text-indigo-900 underline">{w.prompt}</Link>{w.error_message && <span className="block truncate text-xs text-slate-600">{w.error_message}</span>}</td>
              <td className="px-3 py-2"><StatusBadge status={w.status} /></td><td className="px-3 py-2">{w.plan_meta?.agentSteps ?? "-"}</td>
              <td className="px-3 py-2">{w.started_at && w.completed_at ? `${((+new Date(w.completed_at) - +new Date(w.started_at)) / 1000).toFixed(1)} s` : "-"}</td>
              <td className="whitespace-nowrap px-3 py-2">{fmtDateTime(w.created_at, env.tz)}</td></tr>))}</tbody></table></div>)}
      <nav aria-label="Pagination" className="mt-3 flex items-center justify-between text-sm"><span>Page {page} of {pages}</span><span className="flex gap-2">
        {page > 1 && <Link className={btnGhost} href={`/workflows${qs({ scope: sp.scope, page: String(page - 1) })}`}>Previous</Link>}
        {page < pages && <Link className={btnGhost} href={`/workflows${qs({ scope: sp.scope, page: String(page + 1) })}`}>Next</Link>}</span></nav>
    </>
  );
}
