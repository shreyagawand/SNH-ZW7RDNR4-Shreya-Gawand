import Link from "next/link";
import { redirect } from "next/navigation";
import { ApprovalActions } from "@/components/Controls";
import { Card, Empty, PageHeader } from "@/components/ui";
import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import type { Json } from "@/lib/json";
import { requireUser } from "@/lib/page";

export default async function Approvals() {
  const u = await requireUser();
  if (!u.permissions.includes("approvals:decide")) redirect("/");
  const { data } = await u.db.from("approvals").select("id,workflow_id,requested_by,scope,reason,created_at,workflows(prompt),workflow_steps(tool,description,input),profiles!approvals_requested_by_fkey(name)").eq("status", "pending").order("created_at");
  return (
    <>
      <PageHeader title="Approvals" sub="Requests that need a second person. You cannot approve your own." />
      {!data?.length ? <Empty>Nothing is waiting for approval.</Empty> : (
        <ul className="space-y-3">{data.map((a: Json) => (
          <li key={a.id}><Card>
            <p className="text-sm text-slate-600">{a.profiles?.name} · {fmtDateTime(a.created_at, env.tz)}</p>
            <p className="mt-1 font-medium">“{a.workflows?.prompt}”</p>
            <p className="mt-1 text-sm">{a.workflow_steps?.description}: affects <b>{a.scope?.count}</b> record(s). <code className="rounded bg-slate-100 px-1 text-xs">{a.workflow_steps?.tool}</code></p>
            <p className="mt-1 text-xs text-slate-600">Your approval is valid only for this exact request and record count; if the scope changes it is voided.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">{a.requested_by === u.id ? <p className="text-sm text-amber-900">This is your own request. Another admin must decide.</p> : <ApprovalActions workflowId={a.workflow_id} />}
              <Link className="text-sm text-indigo-900 underline" href={`/workflows/${a.workflow_id}`}>Inspect workflow</Link></div>
          </Card></li>))}</ul>)}
    </>
  );
}
