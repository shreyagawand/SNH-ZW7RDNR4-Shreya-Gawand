import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ToolError, type Registry, type Tool, type ToolCtx } from "../engine/types";
import { resolvePeriod } from "../lib/time";
import {
  FiltersSchema, countTx, getEvents, getReport, getTxById, getTxByRef, groupTx, hasPerm, listTransactions, productMetrics, txDaily, txStats, unwrap,
  type Filters, type Tx,
} from "./queries";
import { FORMATS, compareMetrics, contentHash, failureAnalysis, humanReason, periodReport, productComparison, pct, type ReportContent, type Format } from "./report";

const MAX_SCOPE = 500;
const iso = z.string().datetime();
const PeriodSchema = z.object({ from: iso, to: iso, label: z.string().max(120) });
const slim = (t: Tx) => ({ id: t.id, reference: t.reference, status: t.status, amount_cents: t.amount_cents, failure_reason: t.failure_reason, failure_code: t.failure_code, products: t.products, created_at: t.created_at });

// ---------- shared report plumbing (also used by the manual report builder) ----------
export type ReportSpec = { kind: "failure_analysis" | "period_report" | "product_comparison"; period: z.infer<typeof PeriodSchema>; productIds?: string[] };

export function groupWithPct(groups: { key: string; count: number }[]) {
  const total = groups.reduce((a, g) => a + g.count, 0);
  return { total, groups: groups.map((g) => ({ ...g, pct: pct(g.count, total) })) };
}

/** Collects the same data the plan's steps produce; used by the manual builder so both paths agree. */
export async function collectAndBuild(db: SupabaseClient, spec: ReportSpec, tz: string): Promise<ReportContent> {
  const { from, to } = spec.period;
  if (spec.kind === "failure_analysis") {
    const f: Filters = { status: "failed", from, to, productIds: spec.productIds };
    const [g, examined, ex] = await Promise.all([groupTx(db, { ...f, from, to }, "failure_reason"), countTx(db, { from, to, productIds: spec.productIds }), listTransactions(db, f, { pageSize: 10 })]);
    return failureAnalysis({ period: spec.period, examined, ...groupWithPct(g), examples: ex.rows });
  }
  if (spec.kind === "period_report") {
    const [stats, daily, g] = await Promise.all([txStats(db, from, to, spec.productIds), txDaily(db, from, to, tz, spec.productIds), groupTx(db, { status: "failed", from, to, productIds: spec.productIds }, "failure_reason")]);
    return periodReport({ period: spec.period, stats, daily, groups: groupWithPct(g).groups });
  }
  return productComparison({ period: spec.period, cmp: compareMetrics(await productMetrics(db, from, to, spec.productIds)) });
}

export async function storeReport(db: SupabaseClient, userId: string, spec: ReportSpec, content: ReportContent, key: string, workflowId?: string) {
  const hash = contentHash(content);
  const row = { owner_id: userId, workflow_id: workflowId ?? null, kind: spec.kind, title: content.title, period_from: spec.period.from, period_to: spec.period.to, content, content_hash: hash, idempotency_key: key };
  const { error } = await db.from("reports").upsert(row, { onConflict: "idempotency_key", ignoreDuplicates: true });
  unwrap({ data: true, error });
  const { data } = await db.from("reports").select("id,title,kind,content_hash").eq("idempotency_key", key).maybeSingle();
  if (!data) throw new ToolError("PERMISSION_DENIED", "Report could not be created.");
  return { id: data.id as string, title: data.title as string, kind: data.kind as string, hash: data.content_hash as string };
}

// ---------- explanation grounded only in recorded data ----------
export function explainPayment(tx: Tx, events: { id: number; type: string; gateway_message: string | null }[], redacted: boolean) {
  if (tx.status !== "failed") return { headline: `This payment did not fail (status: ${tx.status}).`, evidence: [] as { eventId: number | null; text: string }[], conclusive: true, note: null as string | null };
  const evidence: { eventId: number | null; text: string }[] = [{ eventId: null, text: `Recorded failure category: ${humanReason(tx.failure_reason ?? "unknown")}${tx.failure_code ? ` (gateway code ${tx.failure_code})` : ""}.` }];
  for (const e of events.filter((e) => e.gateway_message)) evidence.push({ eventId: e.id, text: `${e.type}: ${e.gateway_message}` });
  return {
    headline: `Failed because of ${humanReason(tx.failure_reason ?? "an unrecorded reason")}.`,
    evidence, conclusive: !!tx.failure_reason,
    note: redacted ? "Gateway event details are hidden for your role; only the recorded category is shown." : null,
  };
}

const faulty = (ctx: ToolCtx) => ctx.fault === "persistent" || (ctx.fault === "once" && ctx.attempt === 1);

// ---------- tools ----------
const get_transactions: Tool<{ filters: Filters; limit: number }, { rows: ReturnType<typeof slim>[]; total: number }> = {
  name: "get_transactions", description: "Retrieve transactions matching filters (most recent first).",
  schema: z.object({ filters: FiltersSchema, limit: z.number().int().min(1).max(50) }).strict(),
  permission: "transactions:read", risk: "read", retry: "safe",
  run: async ({ filters, limit }, { db }) => { const r = await listTransactions(db, filters, { pageSize: limit }); return { rows: r.rows.map(slim), total: r.total }; },
  verify: async (o, { filters }, { db }) => (o.rows.length <= o.total && (await countTx(db, filters)) === o.total ? "verified" : "failed"),
  summarize: (o) => `${o.total} matching, ${o.rows.length} retrieved.`,
};

const get_transaction_details: Tool<{ ref: string }, { tx: ReturnType<typeof slim> & { customer_ref: string; flagged: boolean }; events: { id: number; type: string; gateway_message: string | null; created_at: string }[]; redacted: boolean; explanation: ReturnType<typeof explainPayment> }> = {
  name: "get_transaction_details", description: "One transaction with its event timeline and an evidence-based explanation.",
  schema: z.object({ ref: z.string().regex(/^TXN-\d{4,}$/) }).strict(),
  permission: "transactions:read", risk: "read", retry: "safe",
  run: async ({ ref }, { db }) => {
    const tx = await getTxByRef(db, ref);
    if (!tx) throw new ToolError("NOT_FOUND", `No payment ${ref} is visible to you.`);
    const canSee = await hasPerm(db, "transactions:read_gateway");
    const events = canSee ? await getEvents(db, tx.id) : [];
    return { tx: { ...slim(tx), customer_ref: tx.customer_ref, flagged: tx.flagged }, events, redacted: !canSee, explanation: explainPayment(tx, events, !canSee) };
  },
  verify: async (o, _i, { db }) => {
    const t = await getTxById(db, o.tx.id);
    const ids = new Set(o.events.map((e) => e.id));
    return t && t.status === o.tx.status && o.explanation.evidence.every((e) => e.eventId === null || ids.has(e.eventId)) ? "verified" : "failed";
  },
  summarize: (o) => o.explanation.headline,
};

const get_product_sales: Tool<{ from: string; to: string; productIds: string[] }, { metrics: Awaited<ReturnType<typeof productMetrics>> }> = {
  name: "get_product_sales", description: "Sales metrics per product for a period.",
  schema: z.object({ from: iso, to: iso, productIds: z.array(z.string().uuid()).min(1).max(10) }).strict(),
  permission: "products:read", risk: "read", retry: "safe",
  run: async (i, { db }) => ({ metrics: await productMetrics(db, i.from, i.to, i.productIds) }),
  verify: async (o, i) => (o.metrics.length === i.productIds.length ? "verified" : "failed"),
  summarize: (o) => `${o.metrics.length} product(s).`,
};

const group_transactions: Tool<{ filters: Filters; field: "failure_reason" | "status" | "product" }, { field: string; examined: number; total: number; groups: { key: string; count: number; pct: number }[] }> = {
  name: "group_transactions", description: "Group transactions by a field; returns counts and percentages.",
  schema: z.object({ filters: FiltersSchema.refine((f) => f.from && f.to, "from/to required"), field: z.enum(["failure_reason", "status", "product"]) }).strict(),
  permission: "transactions:read", risk: "read", retry: "safe",
  run: async ({ filters, field }, { db }) => {
    const g = await groupTx(db, filters as Filters & { from: string; to: string }, field);
    const examined = await countTx(db, { from: filters.from, to: filters.to, productIds: filters.productIds });
    return { field, examined, ...groupWithPct(g) };
  },
  verify: async (o, { filters }, { db }) => ((await countTx(db, filters)) === o.total && o.groups.reduce((a, g) => a + g.count, 0) === o.total ? "verified" : "failed"),
  summarize: (o) => `${o.total} grouped into ${o.groups.length} categories (of ${o.examined} examined).`,
};

const calculate_statistics: Tool<{ from: string; to: string; productIds?: string[] }, { stats: Awaited<ReturnType<typeof txStats>>; daily: Awaited<ReturnType<typeof txDaily>> }> = {
  name: "calculate_statistics", description: "Totals, success rate inputs and a daily series for a period.",
  schema: z.object({ from: iso, to: iso, productIds: z.array(z.string().uuid()).max(10).optional() }).strict(),
  permission: "transactions:read", risk: "read", retry: "safe",
  run: async (i, { db, tz }) => ({ stats: await txStats(db, i.from, i.to, i.productIds), daily: await txDaily(db, i.from, i.to, tz, i.productIds) }),
  verify: async (o, i, { db }) => ((await countTx(db, { from: i.from, to: i.to, productIds: i.productIds })) === o.stats.total ? "verified" : "failed"),
  summarize: (o) => `${o.stats.total} transactions, ${o.stats.failed} failed.`,
};

const compare_products: Tool<{ from: string; to: string; productIds: string[] }, ReturnType<typeof compareMetrics> & { requested: string[] }> = {
  name: "compare_products", description: "Compute comparable metrics for the selected products.",
  schema: z.object({ from: iso, to: iso, productIds: z.array(z.string().uuid()).min(2).max(10) }).strict(),
  permission: "products:read", risk: "read", retry: "safe",
  run: async (i, { depOutputs }) => {
    const m = depOutputs.get_product_sales?.metrics;
    if (!m) throw new ToolError("VALIDATION_FAILED", "Missing sales data from the previous step.");
    return { ...compareMetrics(m), requested: i.productIds };
  },
  verify: async (o) => (o.requested.every((id) => o.rows.some((r) => r.product_id === id)) ? "verified" : "failed"),
  summarize: (o) => `${o.rows.length} products compared${o.missing.length ? `; no sales: ${o.missing.join(", ")}` : ""}.`,
};

const generate_report: Tool<{ kind: ReportSpec["kind"]; period: z.infer<typeof PeriodSchema>; productIds?: string[] }, { id: string; title: string; kind: string; hash: string }> = {
  name: "generate_report", description: "Create and persist a report from the previous steps' results.",
  schema: z.object({ kind: z.enum(["failure_analysis", "period_report", "product_comparison"]), period: PeriodSchema, productIds: z.array(z.string().uuid()).max(10).optional() }).strict(),
  permission: "reports:create", risk: "write", retry: "idempotency_required",
  run: async (i, ctx) => {
    const d = ctx.depOutputs;
    let content: ReportContent;
    if (i.kind === "failure_analysis" && d.group_transactions && d.get_transactions)
      content = failureAnalysis({ period: i.period, examined: d.group_transactions.examined, total: d.group_transactions.total, groups: d.group_transactions.groups, examples: d.get_transactions.rows });
    else if (i.kind === "period_report" && d.calculate_statistics && d.group_transactions)
      content = periodReport({ period: i.period, stats: d.calculate_statistics.stats, daily: d.calculate_statistics.daily, groups: d.group_transactions.groups });
    else if (i.kind === "product_comparison" && d.compare_products) content = productComparison({ period: i.period, cmp: d.compare_products });
    else throw new ToolError("VALIDATION_FAILED", "Report inputs from previous steps are missing.");
    if (faulty(ctx)) throw new ToolError("STORAGE_UNAVAILABLE", "Report store unavailable (injected fault for demos).");
    const key = createHash("sha256").update(`${ctx.workflowId}:generate_report`).digest("hex");
    return storeReport(ctx.db, ctx.userId, { kind: i.kind, period: i.period }, content, key, ctx.workflowId);
  },
  verify: async (o, _i, { db }) => {
    const r = await getReport(db, o.id);
    return r && contentHash(r.content) === o.hash && r.content_hash === o.hash ? "verified" : "failed";
  },
  summarize: (o) => `Report "${o.title}" saved.`,
};

async function renderExport(db: SupabaseClient, reportId: string, format: Format) {
  const r = await getReport(db, reportId);
  if (!r) throw new ToolError("NOT_FOUND", "Report not found.");
  const body = FORMATS[format].render(r.content);
  return { body, bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") };
}
const export_report: Tool<{ reportId?: string; format: Format }, { reportId: string; format: Format; bytes: number; sha256: string; href: string }> = {
  name: "export_report", description: "Prepare a report export (CSV, JSON or Markdown).",
  schema: z.object({ reportId: z.string().uuid().optional(), format: z.enum(["csv", "json", "md"]) }).strict(),
  permission: "reports:export", risk: "read", retry: "safe",
  run: async (i, { db, depOutputs }) => {
    const reportId = i.reportId ?? depOutputs.generate_report?.id;
    if (!reportId) throw new ToolError("NOT_FOUND", "No report to export.");
    const { bytes, sha256 } = await renderExport(db, reportId, i.format);
    return { reportId, format: i.format, bytes, sha256, href: `/api/reports/${reportId}/export?format=${i.format}` };
  },
  verify: async (o, _i, { db }) => { const r = await renderExport(db, o.reportId, o.format); return r.sha256 === o.sha256 && r.bytes === o.bytes ? "verified" : "failed"; },
  summarize: (o) => `${o.format.toUpperCase()} export ready (${o.bytes} bytes).`,
};

async function scopedIds(db: SupabaseClient, f: Filters) {
  const total = await countTx(db, f);
  if (total > MAX_SCOPE) throw new ToolError("VALIDATION_FAILED", `Scope too broad (${total} records; limit ${MAX_SCOPE}). Narrow the request.`);
  const r = await listTransactions(db, f, { pageSize: MAX_SCOPE });
  return r.rows.map((t) => t.id);
}
const flag_transactions: Tool<{ filters: Filters; note?: string }, { count: number; ids: string[] }> = {
  name: "flag_transactions", description: "Flag matching transactions for review (reversible).",
  schema: z.object({ filters: FiltersSchema, note: z.string().max(140).optional() }).strict(),
  permission: "transactions:flag", risk: "write", retry: "idempotency_required",
  needsApproval: (s) => s.count > 5,
  estimate: async ({ filters }, { db }) => ({ count: await countTx(db, filters) }),
  run: async ({ filters, note }, { db }) => {
    const ids = await scopedIds(db, filters);
    if (!ids.length) return { count: 0, ids };
    const { data, error } = await db.from("transactions").update({ flagged: true, flag_note: note ?? "Flagged via AccessFlow" }).in("id", ids).select("id");
    unwrap({ data, error });
    if (!data?.length) throw new ToolError("PERMISSION_DENIED", "No rows could be updated.");
    return { count: data.length, ids };
  },
  verify: async (o, _i, { db }) => {
    if (!o.ids.length) return "verified";
    const { count } = await db.from("transactions").select("id", { count: "exact", head: true }).in("id", o.ids).eq("flagged", true);
    return count === o.ids.length ? "verified" : "failed";
  },
  summarize: (o) => `${o.count} payment(s) flagged.`,
};

const delete_transactions: Tool<{ filters: Filters }, { count: number; ids: string[] }> = {
  name: "delete_transactions", description: "Archive (soft-delete) matching transactions. Reversible by an administrator in the database.",
  schema: z.object({ filters: FiltersSchema }).strict(),
  permission: "transactions:delete", risk: "destructive", retry: "never",
  needsApproval: () => true,
  estimate: async ({ filters }, { db }) => ({ count: await countTx(db, filters) }),
  run: async ({ filters }, { db }) => {
    const ids = await scopedIds(db, filters);
    if (!ids.length) return { count: 0, ids };
    const { data, error } = await db.rpc("archive_transactions", { ids });
    unwrap({ data, error });
    return { count: Number(data), ids };
  },
  verify: async (o, _i, { db }) => {
    if (!o.ids.length) return "verified";
    const { count } = await db.from("transactions").select("id", { count: "exact", head: true }).in("id", o.ids);
    return count === 0 ? "verified" : "failed";
  },
  summarize: (o) => `${o.count} payment(s) archived.`,
};

const ViewSchema = z.discriminatedUnion("to", [
  z.object({ to: z.literal("report"), reportId: z.string().uuid().optional() }).strict(),
  z.object({ to: z.literal("payments"), status: z.enum(["succeeded", "failed", "pending", "refunded"]).optional(), period: z.string().max(40).optional(), productId: z.string().uuid().optional(), q: z.string().max(40).optional(), flagged: z.boolean().optional() }).strict(),
  z.object({ to: z.literal("payment"), ref: z.string().regex(/^TXN-\d{4,}$/) }).strict(),
]);
type View = z.infer<typeof ViewSchema>;
export function paymentsHref(v: { status?: string; period?: string; productId?: string; q?: string; flagged?: boolean }) {
  const p = new URLSearchParams();
  if (v.status) p.set("status", v.status);
  if (v.period) p.set("period", v.period);
  if (v.productId) p.set("product", v.productId);
  if (v.q) p.set("q", v.q);
  if (v.flagged) p.set("flagged", "1");
  return `/payments${p.size ? `?${p}` : ""}`;
}
export function viewFilters(v: Extract<View, { to: "payments" }>, now: Date, tz: string): Filters {
  const per = v.period ? resolvePeriod(v.period, now, tz) : null;
  return { status: v.status, from: per?.from.toISOString(), to: per?.to.toISOString(), productIds: v.productId ? [v.productId] : undefined, q: v.q, flagged: v.flagged };
}
const open_view: Tool<View, { href: string; count?: number; title: string }> = {
  name: "open_view", description: "Move the application's real UI to an allowlisted screen.",
  schema: ViewSchema,
  permission: (i: View) => (i.to === "report" ? "reports:read" : "transactions:read"),
  risk: "read", retry: "safe",
  run: async (i, { db, depOutputs, tz }) => {
    if (i.to === "report") {
      const id = i.reportId ?? depOutputs.generate_report?.id;
      const r = id ? await getReport(db, id) : null;
      if (!r) throw new ToolError("NOT_FOUND", "Report not found.");
      return { href: `/reports/${r.id}`, title: r.title };
    }
    if (i.to === "payment") {
      if (!(await getTxByRef(db, i.ref))) throw new ToolError("NOT_FOUND", `No payment ${i.ref} is visible to you.`);
      return { href: `/payments/${i.ref}`, title: `Payment ${i.ref}` };
    }
    const count = await countTx(db, viewFilters(i, new Date(), tz));
    return { href: paymentsHref(i), count, title: `Payments (${count} match)` };
  },
  verify: async (o, i, { db, tz }) => {
    if (!/^\/(payments(\/TXN-\d+|\?[\w=&%.\-:]*)?|reports\/[0-9a-f-]{36})$/.test(o.href)) return "failed";
    if (i.to === "payments") return (await countTx(db, viewFilters(i, new Date(), tz))) === o.count ? "verified" : "failed";
    return "verified";
  },
  summarize: (o) => `Opened ${o.href}.`,
};

export const registry: Registry = Object.fromEntries(
  [get_transactions, get_transaction_details, get_product_sales, group_transactions, calculate_statistics, compare_products, generate_report, export_report, flag_transactions, delete_transactions, open_view]
    .map((t) => [t.name, t as Tool]),
);
