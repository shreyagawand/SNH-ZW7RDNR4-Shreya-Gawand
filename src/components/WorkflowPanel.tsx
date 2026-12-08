"use client";
import Link from "next/link";
import { useState } from "react";
import type { Json } from "@/lib/json";
import { Icon } from "./icons";
import { PlanGraph } from "./PlanGraph";
import { StepList } from "./StepList";
import { StatusBadge, btnGhost, btnPrimary } from "./ui";
import { useWorkflow } from "./workflow-context";

const FAIL_HELP: Record<string, string> = {
  UNSUPPORTED_INTENT: "That is outside what AccessFlow can do. Try one of the examples.",
  NOT_FOUND: "AccessFlow could not find that item among the data you can see.",
  NO_MATCHING_DATA: "Nothing matched, so nothing was done.",
  VALIDATION_FAILED: "The request could not be turned into a safe plan.",
};

function Clarify({ c, onSubmit, busy }: { c: Json; onSubmit: (a: string[]) => void; busy: boolean }) {
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (v: string) => setSel((s) => (c.multiple ? (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]) : [v]));
  const ok = sel.length >= (c.min ?? 1);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit(sel); }} className="rounded-lg border border-amber-300 bg-amber-50 p-3">
      <fieldset>
        <legend className="text-sm font-medium text-amber-950">{c.question}</legend>
        <div className="mt-2 max-h-56 space-y-1 overflow-auto">
          {c.options.map((o: { value: string; label: string }) => (
            <label key={o.value} className="flex cursor-pointer items-start gap-2 rounded px-1 py-1 text-sm hover:bg-amber-100">
              <input type={c.multiple ? "checkbox" : "radio"} name="clarify" checked={sel.includes(o.value)} onChange={() => toggle(o.value)} className="mt-1" />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button className={`${btnPrimary} mt-3`} disabled={!ok || busy}>Continue</button>
    </form>
  );
}

export function WorkflowPanel() {
  const { wf, busy, error, open, review, setReview, announce, run, clarify, retry, cancel, close } = useWorkflow();
  if (!open) return null;
  const w = wf?.workflow, steps = wf?.steps ?? [], meta = w?.plan_meta;
  const approval = wf?.approvals.at(-1);
  const awaiting = w?.status === "AWAITING_APPROVAL";
  const approvedNow = awaiting && wf?.approvals.some((a) => a.status === "approved");
  const done = w && ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "BLOCKED", "REJECTED", "CANCELLED"].includes(w.status);
  const exp = [...steps].reverse().find((s) => s.tool === "export_report" && s.status === "VERIFIED")?.output;

  return (
    <aside aria-label="Workflow" className="fixed inset-x-0 bottom-0 z-40 flex max-h-[50vh] flex-col border-t border-slate-200 bg-surface shadow-2xl lg:static lg:z-auto lg:max-h-none lg:w-[26rem] lg:shrink-0 lg:sticky lg:top-[73px] lg:h-[calc(100vh-73px)] lg:border-l lg:border-t-0 lg:shadow-none">
      <div className="sr-only" role="status" aria-live="polite">{announce}</div>
      <div className="flex items-center justify-between border-b border-slate-200 bg-surface px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon n="spark" className="h-4 w-4 text-indigo-700" />Workflow</h2>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1 text-xs text-slate-700"><input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} /> Review before running</label>
          <button className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100" onClick={close} aria-label="Close workflow panel"><Icon n="x" className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {!w && !error && <p className="text-sm text-slate-700" aria-busy="true">Interpreting your request…</p>}
        {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
        {w && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2"><StatusBadge status={w.status} />
                <Link href={`/workflows/${w.id}`} className="text-xs text-indigo-800 underline">Action trail</Link></div>
              <p className="mt-2 text-sm font-medium">“{w.prompt}”</p>
            </div>

            {meta && (
              <section aria-label="Interpreted intent" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Understood as</h3>
                <ul className="mt-1 space-y-0.5">{meta.interpretation.map((l: string) => <li key={l}>{l}</li>)}</ul>
                {meta.assumed?.length > 0 && <p className="mt-1 text-xs text-slate-600">Assumed: {meta.assumed.join(", ")}</p>}
                <p className="mt-1 text-xs text-slate-600">Interpreted by {w.provider === "offline" ? "Offline parser mode (rule-based, no AI model)" : w.provider}.</p>
              </section>
            )}

            {w.status === "AWAITING_CLARIFICATION" && w.clarification && <Clarify c={w.clarification} onSubmit={clarify} busy={busy} />}

            {["FAILED", "BLOCKED", "REJECTED"].includes(w.status) && steps.length === 0 && (
              <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900"><span className="font-medium">{w.error_code}:</span> {w.error_message} <span className="block pt-1 text-xs">{FAIL_HELP[w.error_code]}</span></p>
            )}

            {steps.length > 0 && (
              <section aria-label="Plan">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-600">Plan · {steps.length} step{steps.length > 1 ? "s" : ""}</h3>
                {meta && (
                  <div className="mb-2 text-xs text-slate-700">
                    You: <b>1 request</b>{meta.manualClicks !== null ? <> · manual path in the app: <b>≈{meta.manualClicks} interactions</b></> : <> · no single-screen manual equivalent exists</>}
                    {meta.manualPath?.length > 0 && <details className="mt-1"><summary className="cursor-pointer">Show the manual path</summary><ol className="mt-1 list-decimal pl-5">{meta.manualPath.map((p: string) => <li key={p}>{p}</li>)}</ol></details>}
                  </div>
                )}
                <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><PlanGraph steps={steps} /></div>
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Verified steps" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={steps.filter((x) => x.status === "VERIFIED").length}><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${(steps.filter((x) => x.status === "VERIFIED").length / steps.length) * 100}%` }} /></div>
                <StepList steps={steps} onRetry={retry} busy={busy} />
              </section>
            )}

            {w.status === "BLOCKED" && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">Nothing was run. {w.error_message}</p>}

            {w.status === "PLANNED" && (
              <div className="flex gap-2"><button className={btnPrimary} disabled={busy} onClick={run} autoFocus>Run plan</button><button className={btnGhost} disabled={busy} onClick={cancel}>Cancel</button></div>
            )}
            {busy && w.status === "RUNNING" && <p className="text-sm text-slate-700" aria-busy="true">Running, each step is verified before the next begins…</p>}

            {awaiting && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-medium">Approval required</p>
                <p className="mt-1">{approval?.reason ?? "A second user with approval authority must approve this."} {approval?.scope?.count !== undefined && <>Affects <b>{approval.scope.count}</b> record(s).</>}</p>
                {approvedNow ? <><p className="mt-1">Approved. You can continue.</p><button className={`${btnPrimary} mt-2`} disabled={busy} onClick={run}>Continue</button></>
                  : <><p className="mt-1">Waiting for another user (an administrator) to approve at <b>Approvals</b>. This page updates automatically.</p><button className={`${btnGhost} mt-2`} disabled={busy} onClick={cancel}>Cancel request</button></>}
              </div>
            )}

            {w.status === "PARTIALLY_COMPLETED" && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><b>Partly done.</b> Completed steps were kept and are not repeated. {w.error_message}</p>}
            {w.status === "REJECTED" && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">An approver rejected this request. Nothing was changed.</p>}
            {w.status === "COMPLETED" && (
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950">
                <p className="font-medium">Done: every step was verified.</p>
                {exp && <a className={`${btnPrimary} mt-2`} href={exp.href} download>Download {exp.format.toUpperCase()}</a>}
              </div>
            )}
            {done && <p className="text-xs text-slate-600">Started {w.started_at ? new Date(w.started_at).toLocaleTimeString() : "-"}{w.completed_at ? ` · finished ${new Date(w.completed_at).toLocaleTimeString()}` : ""}</p>}
          </>
        )}
      </div>
    </aside>
  );
}
