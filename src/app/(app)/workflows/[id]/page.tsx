import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanGraph } from "@/components/PlanGraph";
import { StepList } from "@/components/StepList";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { requireUser } from "@/lib/page";
import { adminClient } from "@/lib/supabase";

export default async function WorkflowDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, u] = await Promise.all([params, requireUser()]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: w } = await u.db.from("workflows").select("*").eq("id", id).maybeSingle(); // RLS: owner or auditor
  if (!w) notFound();
  const [{ data: steps }, { data: events }, { data: approvals }, { data: valid }] = await Promise.all([
    u.db.from("workflow_steps").select("*").eq("workflow_id", id).order("idx"),
    u.db.from("audit_events").select("id,event_type,message,created_at,hash,prev_hash").eq("workflow_id", id).order("id"),
    u.db.from("approvals").select("*").eq("workflow_id", id).order("created_at"),
    adminClient().rpc("verify_audit_chain", { wf: id }),
  ]);
  const m = w.plan_meta, tz = env.tz;
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/workflows" className="text-indigo-900 underline">← History</Link></p>
      <PageHeader title="Workflow" sub={`Created ${fmtDateTime(w.created_at, tz)}${w.user_id !== u.id ? " · another user's workflow (auditor view)" : ""}`}><StatusBadge status={w.status} /></PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2"><h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Original request</h2><p className="mt-1 text-base font-medium">“{w.prompt}”</p>
          {w.error_message && <p role="alert" className="mt-2 text-sm text-red-900"><b>{w.error_code}:</b> {w.error_message}</p>}</Card>
        <Card><h2 className="mb-1 text-sm font-semibold">Interpreted intent</h2>
          {m ? <ul className="text-sm">{m.interpretation.map((l: string) => <li key={l}>{l}</li>)}</ul> : <p className="text-sm text-slate-600">No plan was created.</p>}
          {m?.assumed?.length > 0 && <p className="mt-1 text-xs text-slate-600">Assumed: {m.assumed.join(", ")}</p>}
          <p className="mt-1 text-xs text-slate-600">Provider: {w.provider ?? "-"}</p>
          <details className="mt-2 text-xs"><summary className="cursor-pointer">Validated goal (JSON)</summary><pre className="mt-1 overflow-auto rounded bg-slate-50 p-2">{JSON.stringify(w.goal, null, 2)}</pre></details></Card>
        <Card><h2 className="mb-1 text-sm font-semibold">Plan summary</h2>
          {m ? <p className="text-sm">{m.agentSteps} step(s) · you: 1 request · manual path: {m.manualClicks !== null ? `≈${m.manualClicks} interactions` : "no single-screen equivalent"}</p> : <p className="text-sm text-slate-600">-</p>}
          {m?.manualPath?.length > 0 && <ol className="mt-1 list-decimal pl-5 text-xs text-slate-700">{m.manualPath.map((p: string) => <li key={p}>{p}</li>)}</ol>}</Card>
        {!!steps?.length && <div className="lg:col-span-2"><h2 className="mb-2 text-sm font-semibold">Plan graph</h2><Card className="mb-4"><PlanGraph steps={steps} /></Card><h2 className="mb-2 text-sm font-semibold">Steps</h2><StepList steps={steps} showIO /></div>}
        {!!approvals?.length && <Card className="lg:col-span-2"><h2 className="mb-2 text-sm font-semibold">Approvals</h2>
          <ul className="space-y-1 text-sm">{approvals.map((a) => <li key={a.id}><StatusBadge status={a.status === "pending" ? "AWAITING_APPROVAL" : a.status === "approved" ? "VERIFIED" : a.status === "rejected" ? "REJECTED" : "CANCELLED"} /> {a.status} · scope {a.scope?.count ?? "?"} record(s) · requested {fmtDateTime(a.created_at, tz)}{a.resolved_at && <> · resolved {fmtDateTime(a.resolved_at, tz)}</>}</li>)}</ul></Card>}
        <Card className="lg:col-span-2"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">Audit trail</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${valid ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900"}`}>{valid ? "✓ Hash chain valid" : "✕ Hash chain broken"}</span></div>
          <ol className="space-y-1 text-sm">{events?.map((e) => <li key={e.id} className="grid grid-cols-[9rem_11rem_1fr] gap-2"><time className="text-xs text-slate-600">{fmtDateTime(e.created_at, tz)}</time><code className="text-xs text-slate-700">{e.event_type}</code><span>{e.message}</span></li>)}</ol>
          <p className="mt-2 text-xs text-slate-500">Each event stores a SHA-256 hash of the previous event; the log cannot be edited or deleted by the application.</p></Card>
      </div>
    </>
  );
}
