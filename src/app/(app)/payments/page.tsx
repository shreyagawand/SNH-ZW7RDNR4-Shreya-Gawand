import Link from "next/link";
import { CreatedBy, Card, Empty, PageHeader, StatusBadge, btnGhost, btnPrimary, input } from "@/components/ui";
import { groupTx, listProducts, listTransactions } from "@/host/queries";
import { env } from "@/lib/env";
import { fmtDateTime, humanReason, inr } from "@/lib/format";
import { qs, requireUser, type SP } from "@/lib/page";
import { PRESETS, resolvePeriod } from "@/lib/time";

export default async function Payments({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams, u = await requireUser();
  const spec = sp.from && sp.to ? `${sp.from}..${sp.to}` : sp.period;
  let per; try { per = spec ? resolvePeriod(spec, new Date(), env.tz) : null; } catch { per = null; }
  const status = (["succeeded", "failed", "pending", "refunded"] as const).find((s) => s === sp.status);
  const filters = { status, from: per?.from.toISOString(), to: per?.to.toISOString(), productIds: sp.product ? [sp.product] : undefined, q: sp.q || undefined, flagged: sp.flagged ? true : undefined };
  const page = Math.max(1, Number(sp.page) || 1);
  const [products, { rows, total }] = await Promise.all([listProducts(u.db), listTransactions(u.db, filters, { page })]);
  const groups = sp.group ? await groupTx(u.db, { ...filters, from: filters.from ?? "2000-01-01T00:00:00Z", to: filters.to ?? "2100-01-01T00:00:00Z" }, "failure_reason") : [];
  const keep = { status: sp.status, period: sp.period, from: sp.from, to: sp.to, product: sp.product, q: sp.q, flagged: sp.flagged, group: sp.group, wf: sp.wf };
  const pages = Math.max(1, Math.ceil(total / 25));
  return (
    <>
      <CreatedBy wf={sp.wf} />
      <PageHeader title="Payments" sub={`${total} transaction(s)${per ? ` · ${per.label}` : ""}`} />
      <form method="get" className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-surface p-4 md:grid-cols-6" aria-label="Filter payments">
        {sp.wf && <input type="hidden" name="wf" value={sp.wf} />}
        <div><label htmlFor="f-status" className="text-xs font-medium">Status</label>
          <select id="f-status" name="status" defaultValue={sp.status ?? ""} className={input}><option value="">All</option>{["succeeded", "failed", "pending", "refunded"].map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label htmlFor="f-period" className="text-xs font-medium">Period</label>
          <select id="f-period" name="period" defaultValue={sp.period ?? ""} className={input}><option value="">All time</option>{PRESETS.map((p) => <option key={p} value={p}>{p.replace(/_/g, " ")}</option>)}</select></div>
        <div><label htmlFor="f-from" className="text-xs font-medium">From (optional)</label><input id="f-from" type="date" name="from" defaultValue={sp.from} className={input} /></div>
        <div><label htmlFor="f-to" className="text-xs font-medium">To</label><input id="f-to" type="date" name="to" defaultValue={sp.to} className={input} /></div>
        <div><label htmlFor="f-product" className="text-xs font-medium">Product</label>
          <select id="f-product" name="product" defaultValue={sp.product ?? ""} className={input}><option value="">All</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div><label htmlFor="f-q" className="text-xs font-medium">Reference</label><input id="f-q" name="q" defaultValue={sp.q} placeholder="TXN-…" className={input} /></div>
        <div className="flex items-center gap-4 md:col-span-4 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" name="flagged" value="1" defaultChecked={!!sp.flagged} /> Flagged only</label>
          <label className="flex items-center gap-1"><input type="checkbox" name="group" value="1" defaultChecked={!!sp.group} /> Group by failure reason</label>
        </div>
        <div className="flex gap-2 md:col-span-2 md:justify-end"><button className={btnPrimary}>Apply filters</button><Link href="/payments" className={btnGhost}>Reset</Link></div>
      </form>
      {sp.group && (
        <Card className="mb-4"><h2 className="mb-2 text-sm font-semibold">Failure reasons in this selection</h2>
          {groups.length ? <ul className="space-y-1 text-sm">{groups.map((g) => <li key={g.key} className="flex justify-between"><span>{humanReason(g.key)}</span><b>{g.count}</b></li>)}</ul> : <p className="text-sm text-slate-600">No rows to group.</p>}</Card>
      )}
      {rows.length === 0 ? <Empty>No payments match these filters.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Payments</caption>
            <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{["Reference", "Time", "Product", "Amount", "Status", "Failure reason", ""].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2 font-medium"><Link className="text-indigo-900 underline" href={`/payments/${t.reference}`}>{t.reference}</Link></td>
                  <td className="whitespace-nowrap px-3 py-2">{fmtDateTime(t.created_at, env.tz)}</td><td className="px-3 py-2">{t.products?.name}</td><td className="px-3 py-2">{inr(t.amount_cents)}</td>
                  <td className="px-3 py-2"><StatusBadge status={t.status} /></td><td className="px-3 py-2">{t.failure_reason ? humanReason(t.failure_reason) : "-"}</td>
                  <td className="px-3 py-2">{t.flagged && <span title={t.flag_note ?? "Flagged"}>⚑ <span className="sr-only">Flagged for review</span></span>}</td>
                </tr>))}
            </tbody>
          </table>
        </div>)}
      <nav aria-label="Pagination" className="mt-3 flex items-center justify-between text-sm">
        <span>Page {page} of {pages}</span>
        <span className="flex gap-2">
          {page > 1 && <Link className={btnGhost} href={`/payments${qs({ ...keep, page: String(page - 1) })}`}>Previous</Link>}
          {page < pages && <Link className={btnGhost} href={`/payments${qs({ ...keep, page: String(page + 1) })}`}>Next</Link>}
        </span>
      </nav>
    </>
  );
}
