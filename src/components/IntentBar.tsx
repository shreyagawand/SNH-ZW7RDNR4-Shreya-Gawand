"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useWorkflow } from "./workflow-context";
import { Icon } from "./icons";
import { btnPrimary } from "./ui";

export const EXAMPLES = [
  "Find today's failed transactions, identify the most common failure reason, and prepare a report.",
  "Prepare a monthly performance report using last month's data.",
  "Compare Aurora Headphones, Nimbus Speaker and Pulse Watch on last month's sales.",
  "Find why this payment failed.",
  "Show failed payments from yesterday.",
  "Flag all failed payments today for review.",
  "Export my latest report as CSV.",
  "Delete all failed transactions.",
];

type Recognition = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start(): void };
const speechCtor = (): (new () => Recognition) | undefined => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const noopSubscribe = () => () => {};

export function IntentBar() {
  const { submit, busy } = useWorkflow();
  const [text, setText] = useState(""), [err, setErr] = useState(""), [listening, setListening] = useState(false);
  const canSpeak = useSyncExternalStore(noopSubscribe, () => !!speechCtor(), () => false);
  const ref = useRef<HTMLInputElement>(null);
  const speak = () => {
    const SR = speechCtor();
    if (!SR) return;
    const r = new SR(); r.lang = "en-IN"; r.interimResults = false;
    r.onresult = (e) => { setText(e.results[0][0].transcript); ref.current?.focus(); };
    r.onerror = () => setErr("Voice input did not work. You can type your goal instead.");
    r.onend = () => setListening(false);
    setErr(""); setListening(true); r.start();
  };
  useEffect(() => {
    const onPrompt = (e: Event) => { setText((e as CustomEvent<string>).detail); ref.current?.focus(); };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if ((e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag)) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("af:prompt", onPrompt); window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("af:prompt", onPrompt); window.removeEventListener("keydown", onKey); };
  }, []);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return setErr("Describe what you want to do, for example “Show failed payments from yesterday”.");
    if (t.length > 500) return setErr("Please keep the request under 500 characters.");
    setErr(""); setText(""); void submit(t);
  };
  return (
    <form onSubmit={go} className="flex-1" role="search" aria-label="Describe your goal">
      <div className="flex items-center gap-1.5 rounded-2xl border border-slate-300 bg-surface p-1.5 shadow-[0_2px_12px_-4px_rgba(79,70,229,.25)] transition focus-within:border-indigo-400 focus-within:shadow-[0_0_0_4px_rgba(99,102,241,.18)]">
        <Icon n="spark" className="ml-2 h-5 w-5 shrink-0 text-indigo-700" />
        <div className="relative min-w-0 flex-1">
          <label htmlFor="intent" className="sr-only">Describe your goal in plain language</label>
          <input id="intent" ref={ref} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} autoComplete="off" disabled={busy}
            placeholder="Describe your goal…" aria-describedby={err ? "intent-err" : undefined} aria-invalid={!!err}
            className="w-full bg-transparent px-2 py-2 pr-9 text-sm text-slate-900 outline-none focus-visible:outline-none" />
          <kbd className="pointer-events-none absolute right-1 top-1/2 hidden -translate-y-1/2 rounded border border-slate-300 bg-slate-50 px-1.5 text-[11px] text-slate-600 sm:block" aria-hidden>/</kbd>
        </div>
        {canSpeak && <button type="button" onClick={speak} disabled={busy || listening} aria-pressed={listening} aria-label="Speak your goal" title="Speak your goal (uses your browser's speech recognition)" className="flex h-9 items-center gap-1 rounded-xl px-2.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-50">{listening ? <span className="text-xs text-red-800">● Listening…</span> : <Icon n="mic" className="h-[18px] w-[18px]" />}</button>}
        <details className="relative hidden sm:block">
          <summary className="flex h-9 cursor-pointer list-none items-center rounded-xl px-3 text-sm text-slate-700 hover:bg-slate-100">Examples</summary>
          <ul className="absolute right-0 z-30 mt-2 w-[min(28rem,90vw)] rounded-xl border border-slate-200 bg-surface p-1.5 shadow-xl">
            {EXAMPLES.map((x) => <li key={x}><button type="button" className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50" onClick={(e) => { setText(x); ref.current?.focus(); (e.currentTarget.closest("details") as HTMLDetailsElement).open = false; }}>{x}</button></li>)}
          </ul>
        </details>
        <button className={`${btnPrimary} h-9`} disabled={busy}>{busy ? "Working…" : "Do it"}</button>
      </div>
      {err && <p id="intent-err" role="alert" className="mt-1.5 px-2 text-sm text-red-800">{err}</p>}
    </form>
  );
}
