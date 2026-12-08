"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { btnPrimary, input } from "@/components/ui";
import { browserClient } from "@/lib/supabase-browser";

const DEMO = [
  ["viewer@accessflow.test", "Viewer: can read, cannot create or export"],
  ["analyst@accessflow.test", "Analyst: reports, export, flag"],
  ["admin@accessflow.test", "Admin: approvals, delete, audit, settings"],
  ["admin2@accessflow.test", "Second admin: approves the first admin's requests"],
];
const PILLARS: [IconName, string, string][] = [
  ["spark", "One sentence in", "Describe the goal. Not a chatbot: it drives the real application."],
  ["shield", "Checked before it runs", "Shortest valid plan, per-step permissions, second-person approval for risky actions."],
  ["check", "Verified and auditable", "Every step is read back and recorded in a tamper-evident trail."],
];

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await browserClient().auth.signInWithPassword({ email, password });
    if (error) { setErr("Those details did not match an account."); setBusy(false); return; }
    router.replace("/"); router.refresh();
  };
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-indigo-700 p-12 text-white lg:flex lg:flex-col lg:justify-between" aria-label="About AccessFlow">
        <div aria-hidden className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-black/20 blur-3xl" />
        <div className="relative flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><Icon n="spark" /></span><span className="text-xl font-semibold tracking-tight">AccessFlow</span></div>
        <div className="relative">
          <p className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Say the goal.<br />The app does the workflow.</p>
          <ul className="mt-10 space-y-6">{PILLARS.map(([i, t, d]) => <li key={t} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20"><Icon n={i} className="h-5 w-5" /></span><span><b className="block font-medium">{t}</b><span className="text-sm text-white/80">{d}</span></span></li>)}</ul>
        </div>
        <p className="relative text-xs text-white/70">SNH-WD-05 · WebIntentOS · Demo data is synthetic.</p>
      </aside>
      <main className="relative flex items-center justify-center p-6">
        <ThemeToggle className="absolute right-6 top-6" />
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 text-slate-600">Describe your goal. The application does the workflow.</p>
          <form onSubmit={go} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-surface p-6 shadow-sm">
            <div><label htmlFor="email" className="text-sm font-medium">Email</label><input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1.5`} /></div>
            <div><label htmlFor="pw" className="text-sm font-medium">Password</label><input id="pw" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} mt-1.5`} /></div>
            {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
            <button className={`${btnPrimary} w-full py-2.5`} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <section className="mt-6 rounded-2xl border border-dashed border-slate-300 p-5 text-sm" aria-label="Demo accounts">
            <h2 className="font-semibold">Demo accounts</h2>
            <p className="text-slate-600">Seeded sample data only. Password for all: <code className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-xs">AccessFlow-demo-1</code></p>
            <ul className="mt-3 space-y-2">{DEMO.map(([e, d]) => <li key={e}><button type="button" className="text-left font-medium text-indigo-900 underline underline-offset-2" onClick={() => { setEmail(e); setPassword("AccessFlow-demo-1"); }}>{e}</button><span className="block text-xs text-slate-600">{d}</span></li>)}</ul>
          </section>
        </div>
      </main>
    </div>
  );
}
