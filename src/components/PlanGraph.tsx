type N = { idx: number; tool: string; status: string; deps: number[] };

const TONE: Record<string, string> = {
  VERIFIED: "fill-emerald-50 stroke-emerald-600", RUNNING: "fill-sky-50 stroke-sky-600", EXECUTED: "fill-sky-50 stroke-sky-600",
  AWAITING_APPROVAL: "fill-amber-50 stroke-amber-600", UNCERTAIN: "fill-amber-50 stroke-amber-600",
  FAILED: "fill-red-50 stroke-red-600", BLOCKED: "fill-red-50 stroke-red-600", SKIPPED: "fill-slate-100 stroke-slate-400", PENDING: "fill-surface stroke-slate-400",
};
const MARK: Record<string, string> = { VERIFIED: "✓", FAILED: "✕", BLOCKED: "⛔", RUNNING: "▶", AWAITING_APPROVAL: "⏸", UNCERTAIN: "?", SKIPPED: "↷" };
const NW = 168, NH = 34, GX = 12, GY = 26;

/** The plan as a dependency graph (steps layered by longest dependency chain). The step list is the accessible equivalent. */
export function PlanGraph({ steps }: { steps: N[] }) {
  if (!steps.length) return null;
  const by = new Map(steps.map((s) => [s.idx, s])), lvl = new Map<number, number>();
  const level = (i: number): number => {
    if (!lvl.has(i)) lvl.set(i, 1 + Math.max(-1, ...(by.get(i)!.deps ?? []).filter((d) => by.has(d)).map(level)));
    return lvl.get(i)!;
  };
  steps.forEach((s) => level(s.idx));
  const rows: N[][] = [];
  steps.forEach((s) => (rows[lvl.get(s.idx)!] ??= []).push(s));
  const W = Math.max(...rows.map((r) => r.length)) * (NW + GX) - GX, H = rows.length * (NH + GY) - GY;
  const pos = new Map<number, { x: number; y: number }>();
  rows.forEach((r, y) => r.forEach((s, k) => pos.set(s.idx, { x: (W - (r.length * (NW + GX) - GX)) / 2 + k * (NW + GX), y: y * (NH + GY) })));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full" style={{ maxWidth: W }} role="img" aria-label={`Plan graph: ${steps.length} steps. The step list below has the same information.`}>
      <defs><marker id="pg-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" className="fill-slate-400" /></marker></defs>
      {steps.flatMap((s) => (s.deps ?? []).filter((d) => pos.has(d)).map((d) => {
        const a = pos.get(d)!, b = pos.get(s.idx)!, x1 = a.x + NW / 2, y1 = a.y + NH, x2 = b.x + NW / 2, y2 = b.y, m = (y1 + y2) / 2;
        return <path key={`${d}-${s.idx}`} d={`M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2 - 2}`} className="fill-none stroke-slate-400" strokeWidth="1.5" markerEnd="url(#pg-arrow)" />;
      }))}
      {steps.map((s) => {
        const p = pos.get(s.idx)!;
        return (
          <g key={s.idx} transform={`translate(${p.x} ${p.y})`}>
            <title>{`Step ${s.idx + 1}: ${s.tool}: ${s.status.toLowerCase().replace(/_/g, " ")}`}</title>
            <rect width={NW} height={NH} rx="8" strokeWidth="1.5" className={TONE[s.status] ?? TONE.PENDING} />
            <text x="10" y={NH / 2 + 4} className="fill-slate-900 text-[11px] font-medium">{`${s.idx + 1}. ${s.tool}`}</text>
            <text x={NW - 10} y={NH / 2 + 4} textAnchor="end" className="fill-slate-700 text-[12px]">{MARK[s.status] ?? ""}</text>
          </g>
        );
      })}
    </svg>
  );
}
