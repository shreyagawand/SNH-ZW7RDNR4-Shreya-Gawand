import type { ReportContent } from "@/host/report";

export function ReportView({ c }: { c: ReportContent }) {
  return (
    <article className="space-y-4">
      <p className="rounded-lg border border-slate-200 bg-surface p-4 text-base font-medium">{c.summary}</p>
      {c.blocks.map((b, i) => {
        if (b.type === "kpis") return <ul key={i} className="grid grid-cols-2 gap-3 md:grid-cols-4">{b.items.map((k) => <li key={k.label} className="rounded-2xl border border-slate-200 bg-surface p-4"><p className="text-xs uppercase tracking-wide text-slate-600">{k.label}</p><p className="mt-1 text-xl font-semibold">{k.value}</p></li>)}</ul>;
        if (b.type === "text") return <p key={i} className="text-xs text-slate-600">{b.text}</p>;
        if (b.type === "bars") {
          const max = Math.max(1, ...b.items.map((x) => x.value));
          return (
            <section key={i} className="rounded-2xl border border-slate-200 bg-surface p-4"><h2 className="mb-2 text-sm font-semibold">{b.title}</h2>
              <ul className="space-y-1.5">{b.items.map((x) => <li key={x.label} className="grid grid-cols-[10rem_1fr_9rem] items-center gap-2 text-sm"><span className="truncate capitalize">{x.label}</span><span className="h-3 rounded bg-slate-100" aria-hidden><span className="block h-3 rounded bg-indigo-700" style={{ width: `${(x.value / max) * 100}%` }} /></span><span className="text-right tabular-nums">{x.display}</span></li>)}</ul></section>
          );
        }
        return (
          <section key={i} className="overflow-x-auto rounded-2xl border border-slate-200 bg-surface"><h2 className="px-4 pt-3 text-sm font-semibold">{b.title}</h2>
            <table className="mt-2 w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>{b.columns.map((h) => <th key={h} scope="col" className="px-4 py-2">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{b.rows.map((r, j) => <tr key={j}>{r.map((v, k) => k === 0 ? <th key={k} scope="row" className="px-4 py-2 font-medium">{v}</th> : <td key={k} className="px-4 py-2">{v}</td>)}</tr>)}</tbody></table></section>
        );
      })}
    </article>
  );
}
