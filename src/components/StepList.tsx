import type { Json } from "@/lib/json";
import { stepSummary } from "@/lib/summaries";
import { StatusBadge, btnGhost } from "./ui";

type S = { id: string; idx: number; tool: string; description: string; input: Json; output: Json; status: string; policy: Json; attempt_count: number; error_code: string | null; error_message: string | null; required_permission: string | null };

const POLICY: Record<string, string> = { allow: "✓ Permission granted", deny: "⛔ Permission denied", approval: "⏸ Needs approval" };

export function StepList({ steps, onRetry, busy, showIO }: { steps: S[]; onRetry?: (id: string) => void; busy?: boolean; showIO?: boolean }) {
  return (
    <ol className="space-y-2">
      {steps.map((s) => (
        <li key={s.id} className="rounded-xl border border-slate-200 bg-surface p-3.5" aria-label={`Step ${s.idx + 1}: ${s.description}`}>
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium"><span className="text-slate-600">{s.idx + 1}.</span> {s.description}</p>
            <StatusBadge status={s.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            <code className="rounded bg-slate-100 px-1">{s.tool}</code>
            {s.policy?.decision && <> · {POLICY[s.policy.decision]}{s.required_permission && <> (<code>{s.required_permission}</code>)</>}</>}
            {s.attempt_count > 1 && <> · {s.attempt_count} attempts</>}
          </p>
          {s.policy?.decision !== "allow" && s.policy?.reason && <p className="mt-1 text-xs text-slate-700">{s.policy.reason}</p>}
          {s.status === "VERIFIED" && <p className="mt-1 text-sm text-emerald-900">{stepSummary(s.tool, s.output)}</p>}
          {s.tool === "get_transaction_details" && s.output?.explanation && <Explanation e={s.output.explanation} />}
          {["FAILED", "UNCERTAIN", "BLOCKED"].includes(s.status) && s.error_message && (
            <p role="alert" className="mt-1 text-sm text-red-900"><span className="font-medium">{s.error_code}:</span> {s.error_message}</p>
          )}
          {s.status === "SKIPPED" && s.error_message && <p className="mt-1 text-xs text-slate-600">{s.error_message}</p>}
          {onRetry && s.status === "FAILED" && s.tool !== "delete_transactions" && <button className={`${btnGhost} mt-2`} disabled={busy} onClick={() => onRetry(s.id)}>Retry this step</button>}
          {showIO && (
            <details className="mt-2 text-xs"><summary className="cursor-pointer text-slate-700">Input / output</summary>
              <pre className="mt-1 max-h-60 overflow-auto rounded bg-slate-50 p-2">{JSON.stringify({ input: s.input, output: s.output }, null, 2)}</pre>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}

export function Explanation({ e }: { e: { headline: string; evidence: { eventId: number | null; text: string }[]; conclusive: boolean; note: string | null } }) {
  return (
    <div className="mt-2 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-950">
      <p className="font-medium">{e.headline}</p>
      <ul className="mt-1 list-disc pl-5 text-xs">{e.evidence.map((x, i) => <li key={i}>{x.text}{x.eventId ? <span className="text-indigo-800"> (event #{x.eventId})</span> : null}</li>)}</ul>
      {e.note && <p className="mt-1 text-xs italic">{e.note}</p>}
    </div>
  );
}
