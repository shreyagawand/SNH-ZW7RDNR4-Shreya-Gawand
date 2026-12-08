import { FaultControl } from "@/components/Controls";
import { Card, PageHeader } from "@/components/ui";
import { faultMode } from "@/engine/executor";
import { env } from "@/lib/env";
import { requireUser } from "@/lib/page";
import { adminClient } from "@/lib/supabase";
import { PROVIDERS } from "@/llm/providers";

export default async function Settings() {
  const u = await requireUser(), mode = await faultMode(adminClient());
  const { data: rp } = await adminClient().from("role_permissions").select("role,permission"); // static policy table, same for everyone
  const perms = [...new Set((rp ?? []).map((r) => r.permission))].sort(), has = (r: string, p: string) => (rp ?? []).some((x) => x.role === r && x.permission === p);
  return (
    <>
      <PageHeader title="Settings" sub="Your access and how requests are interpreted" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-1 text-sm font-semibold">Your access</h2><p className="text-sm">Signed in as <b>{u.name}</b> ({u.role}). Permissions are enforced on the server and again in the database.</p>
          <ul className="mt-2 flex flex-wrap gap-1">{u.permissions.sort().map((p) => <li key={p}><code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{p}</code></li>)}</ul></Card>
        <Card><h2 className="mb-1 text-sm font-semibold">Intent interpretation</h2>
          <p className="text-sm text-slate-700">Providers are tried in order; the rule-based parser is the last resort. Only synthetic demo data is ever sent to a provider.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{env.providers.map((p) => <li key={p}>{p === "offline" ? "offline: rule-based parser (always available)" : `${p} (${PROVIDERS[p]?.model}): ${PROVIDERS[p]?.configured() ? "configured" : "not configured, skipped"}`}</li>)}</ol>
          <p className="mt-2 text-xs text-slate-600">Application timezone: {env.tz}</p></Card>
        <Card className="lg:col-span-2 overflow-x-auto"><h2 className="mb-2 text-sm font-semibold">Role permission matrix</h2>
          <table className="w-full text-left text-sm"><caption className="sr-only">Which role holds which permission</caption>
            <thead className="text-xs uppercase text-slate-600"><tr><th scope="col" className="py-1 pr-4">Permission</th>{["viewer", "analyst", "admin"].map((r) => <th key={r} scope="col" className={`px-3 capitalize ${r === u.role ? "text-indigo-900" : ""}`}>{r}{r === u.role ? " (you)" : ""}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{perms.map((p) => <tr key={p}><th scope="row" className="py-1 pr-4 font-mono text-xs font-normal">{p}</th>{["viewer", "analyst", "admin"].map((r) => <td key={r} className="px-3">{has(r, p) ? <span aria-label="granted">✓</span> : <span className="text-slate-400" aria-label="not granted">-</span>}</td>)}</tr>)}</tbody></table>
          <p className="mt-2 text-xs text-slate-600">Enforced in the policy engine before every step and again by database row-level security. Actions above the approval threshold additionally need a second admin.</p></Card>
        {u.permissions.includes("settings:fault") && <Card className="lg:col-span-2"><FaultControl mode={mode} /></Card>}
      </div>
    </>
  );
}
