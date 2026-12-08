"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { btnGhost, btnPrimary } from "./ui";

async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? "Request failed");
  return j;
}

export function ApprovalActions({ workflowId }: { workflowId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const act = async (d: "approve" | "reject") => { setBusy(true); setErr(""); try { await post(`/api/workflows/${workflowId}/${d}`, {}); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className={btnPrimary} disabled={busy} onClick={() => act("approve")}>Approve</button>
      <button className={btnGhost} disabled={busy} onClick={() => act("reject")}>Reject</button>
      {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
    </div>
  );
}

export function FaultControl({ mode }: { mode: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = async (m: string) => { setBusy(true); setErr(""); try { await post("/api/settings/fault", { mode: m }); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <fieldset disabled={busy}>
      <legend className="text-sm font-medium">Fault injection (demo tooling)</legend>
      <p className="mb-2 text-sm text-slate-700">Makes saving a report fail on purpose so failure handling can be shown. <b>once</b>: the first attempt fails and the safe retry succeeds. <b>persistent</b>: every attempt fails, leaving a partially completed workflow.</p>
      <div className="flex gap-2" role="radiogroup" aria-label="Fault mode">
        {["off", "once", "persistent"].map((m) => <button key={m} role="radio" aria-checked={mode === m} onClick={() => set(m)} className={`${btnGhost} ${mode === m ? "!border-indigo-700 !bg-indigo-50 font-semibold" : ""}`}>{m}</button>)}
      </div>
      {err && <p role="alert" className="mt-1 text-sm text-red-800">{err}</p>}
    </fieldset>
  );
}
