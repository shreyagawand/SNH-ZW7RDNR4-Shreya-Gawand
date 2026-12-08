import { Card, Empty, PageHeader, btnPrimary, input } from "@/components/ui";
import { productMetrics } from "@/host/queries";
import { env } from "@/lib/env";
import { inr } from "@/lib/format";
import { requireUser, type SP } from "@/lib/page";
import { PRESETS, resolvePeriod } from "@/lib/time";

export default async function Products({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams, u = await requireUser();
  const spec = PRESETS.find((p) => p === sp.period) ?? "last_month", per = resolvePeriod(spec, new Date(), env.tz);
  const rows = await productMetrics(u.db, per.from.toISOString(), per.to.toISOString());
  return (
    <>
      <PageHeader title="Products" sub={`Sales metrics · ${per.label}`} />
      <form className="mb-4 flex items-end gap-2" aria-label="Choose period">
        <div><label htmlFor="period" className="text-xs font-medium">Period</label><select id="period" name="period" defaultValue={spec} className={`${input} w-48`}>{PRESETS.map((p) => <option key={p} value={p}>{p.replace(/_/g, " ")}</option>)}</select></div>
        <button className={btnPrimary}>Show</button>
      </form>
      {!rows.length ? <Empty>No products visible to you.</Empty> : (
        <Card className="overflow-x-auto p-0"><table className="w-full text-left text-sm"><caption className="sr-only">Product sales metrics</caption>
          <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{["Product", "Units", "Orders", "Gross", "Discounts", "Refunded", "Net", "Failed payments"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map((r) => <tr key={r.product_id}><th scope="row" className="px-3 py-2 font-medium">{r.name}</th><td className="px-3 py-2">{r.units}</td><td className="px-3 py-2">{r.orders}</td><td className="px-3 py-2">{inr(r.gross_cents)}</td><td className="px-3 py-2">{inr(r.discount_cents)}</td><td className="px-3 py-2">{inr(r.refunded_cents)}</td><td className="px-3 py-2 font-semibold">{inr(r.net_cents)}</td><td className="px-3 py-2">{r.failed_count}</td></tr>)}</tbody></table></Card>
      )}
      <p className="mt-3 text-xs text-slate-600">Definitions: units = quantity on succeeded transactions; orders = succeeded transactions; net = gross − discounts − refunded amounts.</p>
    </>
  );
}
