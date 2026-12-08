"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Json } from "@/lib/json";
import { browserClient } from "@/lib/supabase-browser";

export type Step = { id: string; idx: number; tool: string; description: string; input: Json; output: Json; deps: number[]; status: string; policy: Json; attempt_count: number; error_code: string | null; error_message: string | null; required_permission: string | null };
export type Wf = { workflow: Json; steps: Step[]; approvals: Json[] };
type Ctx = {
  wf: Wf | null; busy: boolean; error: string | null; open: boolean; review: boolean; setReview: (v: boolean) => void; announce: string;
  submit: (prompt: string) => Promise<void>; run: () => Promise<void>; clarify: (a: string[]) => Promise<void>; retry: (stepId: string) => Promise<void>; cancel: () => Promise<void>; close: () => void;
};
const C = createContext<Ctx>(null as never);
export const useWorkflow = () => useContext(C);

async function api(path: string, body?: unknown): Promise<Json> {
  const r = await fetch(path, { method: body === undefined ? "GET" : "POST", headers: { "content-type": "application/json" }, body: body === undefined || body === null ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? `Request failed (${r.status})`);
  return j;
}

const subscribeReview = (cb: () => void) => { window.addEventListener("af:review", cb); return () => window.removeEventListener("af:review", cb); };

export function WorkflowProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter(), pathname = usePathname();
  const [wf, setWf] = useState<Wf | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [open, setOpen] = useState(false), [announce, setAnnounce] = useState("");
  const review = useSyncExternalStore(subscribeReview, () => localStorage.getItem("af:review") === "1", () => false);
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; }, [pathname]);
  const setReview = (v: boolean) => { localStorage.setItem("af:review", v ? "1" : "0"); window.dispatchEvent(new Event("af:review")); };

  const id = wf?.workflow.id as string | undefined;
  const refetch = useCallback(async (wid: string) => { try { setWf(await api(`/api/workflows/${wid}`)); } catch { /* transient */ } }, []);

  // live step status via Supabase Realtime (RLS applies); refetch on any change
  useEffect(() => {
    if (!id) return;
    const sb = browserClient(); let t: ReturnType<typeof setTimeout>;
    const bump = () => { clearTimeout(t); t = setTimeout(() => refetch(id), 120); };
    const ch = sb.channel(`wf:${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "workflow_steps", filter: `workflow_id=eq.${id}` }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "workflows", filter: `id=eq.${id}` }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "approvals", filter: `workflow_id=eq.${id}` }, bump)
      .subscribe();
    return () => { clearTimeout(t); sb.removeChannel(ch); };
  }, [id, refetch]);

  const finish = useCallback((r: Wf) => {
    setWf({ ...r, approvals: r.approvals ?? [], steps: r.steps ?? [] });
    const s = r.workflow.status;
    setAnnounce(`Workflow ${s.toLowerCase().replace(/_/g, " ")}.`);
    if (s === "COMPLETED") {
      const href = [...r.steps].reverse().find((x) => x.tool === "open_view" && x.status === "VERIFIED")?.output?.href as string | undefined;
      if (href) router.push(`${href}${href.includes("?") ? "&" : "?"}wf=${r.workflow.id}`);
    }
  }, [router]);

  const guard = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); if (id) refetch(id); } finally { setBusy(false); }
  }, [id, refetch]);

  const execute = useCallback(async (wid: string, path?: string) => { finish(await api(path ?? `/api/workflows/${wid}/execute`, null)); await refetch(wid); }, [finish, refetch]);

  const submit = (prompt: string) => guard(async () => {
    setOpen(true); setWf(null); setAnnounce("Interpreting your request.");
    const r: Wf = await api("/api/workflows/plan", { prompt, uiContext: { route: pathRef.current }, idempotencyKey: crypto.randomUUID() });
    setWf({ ...r, approvals: [] });
    if (r.workflow.status === "PLANNED" && !review) await execute(r.workflow.id);
    else setAnnounce(`Workflow ${r.workflow.status.toLowerCase().replace(/_/g, " ")}.`);
  });
  const run = () => guard(async () => { if (id) await execute(id); });
  const retry = (stepId: string) => guard(async () => { if (id) await execute(id, `/api/workflows/${id}/steps/${stepId}/retry`); });
  const clarify = (answer: string[]) => guard(async () => {
    if (!id) return;
    const r: Wf = await api(`/api/workflows/${id}/clarify`, { answer });
    setWf({ ...r, approvals: [] });
    if (r.workflow.status === "PLANNED" && !review) await execute(id);
  });
  const cancel = () => guard(async () => { if (id) { const r = await api(`/api/workflows/${id}/cancel`, null); setWf({ ...r, approvals: wf?.approvals ?? [] }); } });

  return <C.Provider value={{ wf, busy, error, open, review, setReview, announce, submit, run, clarify, retry, cancel, close: () => setOpen(false) }}>{children}</C.Provider>;
}
