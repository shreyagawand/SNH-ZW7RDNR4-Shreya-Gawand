import Link from "next/link";
import { Icon } from "./icons";

const STATUS: Record<string, { icon: string; cls: string; label: string }> = {
  VERIFIED: { icon: "✓", cls: "bg-emerald-100 text-emerald-900", label: "Verified" },
  COMPLETED: { icon: "✓", cls: "bg-emerald-100 text-emerald-900", label: "Completed" },
  EXECUTED: { icon: "…", cls: "bg-sky-100 text-sky-900", label: "Verifying" },
  RUNNING: { icon: "▶", cls: "bg-sky-100 text-sky-900", label: "Running" },
  PENDING: { icon: "○", cls: "bg-slate-100 text-slate-700", label: "Pending" },
  PLANNED: { icon: "◇", cls: "bg-slate-100 text-slate-800", label: "Planned" },
  DRAFT: { icon: "○", cls: "bg-slate-100 text-slate-700", label: "Draft" },
  AWAITING_APPROVAL: { icon: "⏸", cls: "bg-amber-100 text-amber-900", label: "Awaiting approval" },
  AWAITING_CLARIFICATION: { icon: "?", cls: "bg-amber-100 text-amber-900", label: "Needs your answer" },
  PARTIALLY_COMPLETED: { icon: "◐", cls: "bg-amber-100 text-amber-900", label: "Partially completed" },
  UNCERTAIN: { icon: "?", cls: "bg-amber-100 text-amber-900", label: "Unverified" },
  BLOCKED: { icon: "⛔", cls: "bg-red-100 text-red-900", label: "Blocked" },
  FAILED: { icon: "✕", cls: "bg-red-100 text-red-900", label: "Failed" },
  REJECTED: { icon: "✕", cls: "bg-red-100 text-red-900", label: "Rejected" },
  SKIPPED: { icon: "↷", cls: "bg-slate-100 text-slate-700", label: "Skipped" },
  CANCELLED: { icon: "-", cls: "bg-slate-100 text-slate-700", label: "Cancelled" },
  succeeded: { icon: "✓", cls: "bg-emerald-100 text-emerald-900", label: "Succeeded" },
  failed: { icon: "✕", cls: "bg-red-100 text-red-900", label: "Failed" },
  pending: { icon: "○", cls: "bg-amber-100 text-amber-900", label: "Pending" },
  refunded: { icon: "↩", cls: "bg-violet-100 text-violet-900", label: "Refunded" },
};
/** Status is always icon + text, never colour alone. */
export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { icon: "•", cls: "bg-slate-100 text-slate-700", label: status };
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ring-black/5 dark:ring-white/10 ${s.cls}`}><span aria-hidden>{s.icon}</span>{s.label}</span>;
}

export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) =>
  <section className={`rounded-2xl border border-slate-200 bg-surface p-5 shadow-[0_1px_2px_rgba(16,24,40,.04),0_4px_16px_-8px_rgba(16,24,40,.08)] ${className}`}>{children}</section>;

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[1.65rem] font-semibold leading-tight tracking-tight">{title}</h1>{sub && <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{sub}</p>}</div>
      {children}
    </div>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-2xl border border-dashed border-slate-300 bg-surface/50 p-8 text-center text-sm text-slate-600">{children}</p>;

/** Shown on screens the platform opened, linking back to the audit trail. */
export function CreatedBy({ wf }: { wf?: string }) {
  if (!wf || !/^[0-9a-f-]{36}$/.test(wf)) return null;
  return (
    <p className="mb-4 flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-950" role="status">
      <Icon n="spark" className="h-4 w-4 shrink-0" /> Opened by an AccessFlow workflow.
      <Link href={`/workflows/${wf}`} className="font-medium underline underline-offset-2">View the action trail</Link>
    </p>
  );
}

export const btn = "inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
export const btnPrimary = `${btn} bg-indigo-700 text-white shadow-sm shadow-indigo-700/30 hover:bg-indigo-800`;
export const btnGhost = `${btn} border border-slate-300 bg-surface text-slate-800 shadow-sm hover:bg-slate-50`;
export const input = "w-full rounded-xl border border-slate-300 bg-surface px-3 py-2 text-sm text-slate-900 shadow-sm";
