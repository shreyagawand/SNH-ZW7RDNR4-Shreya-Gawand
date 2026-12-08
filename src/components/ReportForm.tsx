"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { btnPrimary, input } from "./ui";

const KINDS = [["failure_analysis", "Failure analysis"], ["period_report", "Period performance"], ["product_comparison", "Product comparison"]];
const PERIODS = ["today", "yesterday", "last_7_days", "last_30_days", "this_month", "last_month"];

export function ReportForm({ products }: { products: { id: string; name: string }[] }) {
  const router = useRouter();
  const [kind, setKind] = useState("failure_analysis"), [period, setPeriod] = useState("today"), [ids, setIds] = useState<string[]>([]), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, period, productIds: ids.length ? ids : undefined, idempotencyKey: key }) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error?.message ?? "Could not create the report."); setBusy(false); return; }
    router.push(`/reports/${j.id}`);
  };
  return (
    <form onSubmit={submit} className="max-w-xl space-y-4 rounded-xl border border-slate-200 bg-surface p-5">
      <div><label htmlFor="kind" className="text-sm font-medium">Report type</label>
        <select id="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={`${input} mt-1`}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label htmlFor="period" className="text-sm font-medium">Period</label>
        <select id="period" value={period} onChange={(e) => setPeriod(e.target.value)} className={`${input} mt-1`}>{PERIODS.map((p) => <option key={p} value={p}>{p.replace(/_/g, " ")}</option>)}</select></div>
      <fieldset><legend className="text-sm font-medium">Products {kind === "product_comparison" ? "(pick at least two)" : "(optional filter)"}</legend>
        <div className="mt-1 grid grid-cols-2 gap-1">{products.map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ids.includes(p.id)} onChange={() => setIds((s) => s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id])} />{p.name}</label>)}</div></fieldset>
      {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
      <button className={btnPrimary} disabled={busy}>{busy ? "Creating…" : "Create report"}</button>
    </form>
  );
}
