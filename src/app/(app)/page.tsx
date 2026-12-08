import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { PromptChips } from "@/components/PromptChips";
import { Card, Empty, StatusBadge } from "@/components/ui";
import { txStats } from "@/host/queries";
import { env } from "@/lib/env";
import { ago, pct } from "@/lib/format";
import { requireUser } from "@/lib/page";
import { resolvePeriod } from "@/lib/time";

export default async function Overview() {
  const u = await requireUser();
  const t = resolvePeriod("today", new Date(), env.tz);
  const [s, { data: recent }, { data: done }] = await Promise.all([
    txStats(u.db, t.from.toISOString(), t.to.toISOString()),
    u.db.from("workflows").select("id,prompt,status,created_at").eq("user_id", u.id).order("created_at", { ascending: false }).limit(5),
    u.db.from("workflows").select("plan_meta").eq("user_id", u.id).eq("status", "COMPLETED"),
  ]);
  const withBaseline = (done ?? []).filter((w) => typeof w.plan_meta?.manualClicks === "number");
  const saved = withBaseline.reduce((n, w) => n + Math.max(0, w.plan_meta.manualClicks - 1), 0);
  const stat = (label: string, v: string | number, tone: string, icon: IconName) => (
    <Card className="flex items-start justify-between gap-3">
      <div><p className="text-xs font-medium uppercase tracking-wide text-slate-600">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{v}</p></div>
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon n={icon} className="h-5 w-5" /></span>
    </Card>
  );
  return (
    <>
      <div className="relative mb-8 overflow-hidden rounded-3xl border border-indigo-200 bg-indigo-50 p-6 md:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-indigo-400/25 blur-3xl" />
        <h1 className="relative text-3xl font-semibold tracking-tight">Welcome, {u.name.split(" ")[0]}</h1>
        <p className="relative mt-2 max-w-2xl text-slate-700">Say what you want to achieve in the bar above. AccessFlow plans the shortest valid path, checks permissions, runs and verifies each step, then takes you to the result.</p>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4" role="group" aria-label={`Today, ${t.label}`}>
        {stat("Transactions today", s.total, "bg-indigo-50 text-indigo-700", "card")}
        {stat("Failed today", s.failed, "bg-red-100 text-red-800", "alert")}
        {stat("Success rate", `${pct(s.succeeded, s.succeeded + s.failed)}%`, "bg-emerald-100 text-emerald-900", "check")}
        {stat("Pending", s.pending, "bg-amber-100 text-amber-900", "clock")}
      </div>
      {withBaseline.length > 0 && <p className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-950"><Icon n="trend" className="h-4 w-4 shrink-0" /><span><b>{saved}</b> interactions saved across your {withBaseline.length} completed workflow(s) versus the shortest manual path in the app <span className="text-xs">(modelled estimate)</span>.</span></p>}
      <p className="mb-8 text-xs text-slate-600">Sample data only: this is a demo database, not live production data.</p>
      <h2 className="mb-3 text-base font-semibold">Try a goal</h2>
      <PromptChips />
      <h2 className="mb-3 mt-10 text-base font-semibold">Your recent workflows</h2>
      {recent?.length ? (
        <Card className="divide-y divide-slate-100 p-0">
          {recent.map((w) => <Link key={w.id} href={`/workflows/${w.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50"><span className="truncate">{w.prompt}</span><span className="flex shrink-0 items-center gap-3"><StatusBadge status={w.status} /><span className="hidden text-xs text-slate-600 sm:inline">{ago(w.created_at)}</span></span></Link>)}
        </Card>
      ) : <Empty>No workflows yet. Pick an example above.</Empty>}
    </>
  );
}
