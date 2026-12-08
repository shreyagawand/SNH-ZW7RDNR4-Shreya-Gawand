import Link from "next/link";
import { notFound } from "next/navigation";
import { Explanation } from "@/components/StepList";
import { Card, CreatedBy, PageHeader, StatusBadge } from "@/components/ui";
import { getEvents, getTxByRef, hasPerm } from "@/host/queries";
import { explainPayment } from "@/host/tools";
import { env } from "@/lib/env";
import { fmtDateTime, humanReason, inr } from "@/lib/format";
import { requireUser, type SP } from "@/lib/page";

export default async function Payment({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: SP }) {
  const [{ ref }, sp, u] = await Promise.all([params, searchParams, requireUser()]);
  const tx = await getTxByRef(u.db, ref);
  if (!tx) notFound();
  const canSee = await hasPerm(u.db, "transactions:read_gateway");
  const events = canSee ? await getEvents(u.db, tx.id) : [];
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-slate-600">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;
  return (
    <>
      <CreatedBy wf={sp.wf} />
      <p className="mb-2 text-sm"><Link href="/payments" className="text-indigo-900 underline">← Payments</Link></p>
      <PageHeader title={tx.reference} sub={fmtDateTime(tx.created_at, env.tz)}><StatusBadge status={tx.status} /></PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-1 text-sm font-semibold">Details</h2>
          <dl className="divide-y divide-slate-100">{row("Product", tx.products?.name)}{row("Amount", inr(tx.amount_cents))}{row("Discount", inr(tx.discount_cents))}{row("Quantity", tx.quantity)}{row("Customer", tx.customer_ref)}
            {tx.failure_reason && row("Failure", `${humanReason(tx.failure_reason)}${tx.failure_code ? ` (code ${tx.failure_code})` : ""}`)}{tx.flagged && row("Flag", `⚑ ${tx.flag_note ?? "Flagged for review"}`)}</dl></Card>
        <Card><h2 className="mb-1 text-sm font-semibold">{tx.status === "failed" ? "Why this payment failed" : "Status"}</h2>
          <Explanation e={explainPayment(tx, events, !canSee)} /></Card>
        <Card className="lg:col-span-2"><h2 className="mb-2 text-sm font-semibold">Event timeline</h2>
          {!canSee ? <p className="text-sm text-slate-600">Gateway events are hidden for your role.</p> : (
            <ol className="space-y-1 text-sm">{events.map((e) => <li key={e.id}><span className="text-slate-600">{fmtDateTime(e.created_at, env.tz)}</span> · <b>{e.type.replace(/_/g, " ")}</b>{e.gateway_message && <>, {e.gateway_message}</>} <span className="text-xs text-slate-500">(event #{e.id})</span></li>)}</ol>)}
        </Card>
      </div>
    </>
  );
}
