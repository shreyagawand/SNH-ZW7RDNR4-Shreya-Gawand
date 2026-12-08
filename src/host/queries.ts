import type { Json } from "../lib/json.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ToolError } from "../engine/types";
import { STATUSES } from "./goal";

export const FiltersSchema = z.object({
  status: z.enum(STATUSES).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  productIds: z.array(z.string().uuid()).max(10).optional(),
  q: z.string().max(40).optional(),
  flagged: z.boolean().optional(),
}).strict();
export type Filters = z.infer<typeof FiltersSchema>;

export type Tx = {
  id: string; reference: string; amount_cents: number; discount_cents: number; quantity: number; currency: string; status: string;
  failure_code: string | null; failure_reason: string | null; product_id: string; customer_ref: string; flagged: boolean;
  flag_note: string | null; created_at: string; products: { name: string } | null;
};
export type Product = { id: string; sku: string; name: string; category: string; unit_price_cents: number };
export type Metric = { product_id: string; name: string; sku: string; units: number; orders: number; gross_cents: number; discount_cents: number; refunded_cents: number; net_cents: number; failed_count: number };
export type ReportRow = { id: string; owner_id: string; workflow_id: string | null; kind: string; title: string; period_from: string; period_to: string; content: Json; content_hash: string; created_at: string };

const TX_COLS = "id,reference,amount_cents,discount_cents,quantity,currency,status,failure_code,failure_reason,product_id,customer_ref,flagged,flag_note,created_at,products(name)";

/** Maps database/network errors to typed tool errors. */
export function unwrap<T>(res: { data: T | null; error: { code?: string; message: string } | null }): T {
  if (res.error) {
    if (res.error.code === "42501") throw new ToolError("PERMISSION_DENIED", "Not permitted by row-level security.");
    if (/fetch failed|ECONN|ETIMEDOUT/i.test(res.error.message)) throw new ToolError("STORAGE_UNAVAILABLE", "Data store unreachable.");
    throw new ToolError("INTERNAL", res.error.message.slice(0, 300));
  }
  return res.data as T;
}

const esc = (s: string) => s.replace(/[%_\\]/g, (m) => "\\" + m);
function apply(q: Json, f: Filters) {
  if (f.status) q = q.eq("status", f.status);
  if (f.from) q = q.gte("created_at", f.from);
  if (f.to) q = q.lt("created_at", f.to);
  if (f.productIds?.length) q = q.in("product_id", f.productIds);
  if (f.q) q = q.ilike("reference", `%${esc(f.q)}%`);
  if (f.flagged !== undefined) q = q.eq("flagged", f.flagged);
  return q;
}

export async function listTransactions(db: SupabaseClient, f: Filters, opts: { page?: number; pageSize?: number } = {}) {
  const pageSize = opts.pageSize ?? 25, from = ((opts.page ?? 1) - 1) * pageSize;
  const res = await apply(db.from("transactions").select(TX_COLS, { count: "exact" }), f).order("created_at", { ascending: false }).order("id").range(from, from + pageSize - 1);
  if (res.error?.code === "PGRST103") return { rows: [] as Tx[], total: await countTx(db, f) }; // page past the end → empty page, not a 500
  return { rows: unwrap<Tx[]>({ data: res.data, error: res.error }) ?? [], total: res.count ?? 0 };
}

export async function countTx(db: SupabaseClient, f: Filters): Promise<number> {
  const { data, error } = await db.rpc("count_transactions", { p_from: f.from ?? null, p_to: f.to ?? null, p_status: f.status ?? null, p_product: f.productIds?.length ? f.productIds : null, p_flagged: f.flagged ?? null, p_q: f.q ?? null });
  return Number(unwrap({ data, error }));
}
export async function groupTx(db: SupabaseClient, f: Filters & { from: string; to: string }, field: "failure_reason" | "status" | "product") {
  const { data, error } = await db.rpc("tx_group", { p_from: f.from, p_to: f.to, p_status: f.status ?? null, p_product: f.productIds?.length ? f.productIds : null, p_field: field });
  return (unwrap<{ k: string; n: number }[]>({ data, error }) ?? []).map((r) => ({ key: r.k, count: Number(r.n) }));
}
export async function txStats(db: SupabaseClient, from: string, to: string, productIds?: string[]) {
  const { data, error } = await db.rpc("tx_stats", { p_from: from, p_to: to, p_product: productIds?.length ? productIds : null });
  const r = unwrap<Json[]>({ data, error })?.[0] ?? {};
  return { total: +r.total || 0, succeeded: +r.succeeded || 0, failed: +r.failed || 0, pending: +r.pending || 0, refunded: +r.refunded || 0, volume_cents: +r.volume_cents || 0 };
}
export async function txDaily(db: SupabaseClient, from: string, to: string, tz: string, productIds?: string[]) {
  const { data, error } = await db.rpc("tx_daily", { p_from: from, p_to: to, p_product: productIds?.length ? productIds : null, p_tz: tz });
  return (unwrap<Json[]>({ data, error }) ?? []).map((r) => ({ day: r.day as string, total: +r.total, failed: +r.failed }));
}
export async function productMetrics(db: SupabaseClient, from: string, to: string, productIds?: string[]): Promise<Metric[]> {
  const { data, error } = await db.rpc("product_metrics", { p_from: from, p_to: to, p_product: productIds?.length ? productIds : null });
  return (unwrap<Json[]>({ data, error }) ?? []).map((r) => ({ ...r, units: +r.units, orders: +r.orders, gross_cents: +r.gross_cents, discount_cents: +r.discount_cents, refunded_cents: +r.refunded_cents, net_cents: +r.net_cents, failed_count: +r.failed_count }));
}
export async function getTxByRef(db: SupabaseClient, ref: string): Promise<Tx | null> {
  return unwrap<Tx | null>(await db.from("transactions").select(TX_COLS).eq("reference", ref).maybeSingle());
}
export async function getTxById(db: SupabaseClient, id: string): Promise<Tx | null> {
  return unwrap<Tx | null>(await db.from("transactions").select(TX_COLS).eq("id", id).maybeSingle());
}
export async function getEvents(db: SupabaseClient, txId: string) {
  return unwrap<{ id: number; type: string; gateway_message: string | null; created_at: string }[]>(
    await db.from("transaction_events").select("id,type,gateway_message,created_at").eq("transaction_id", txId).order("created_at").order("id")) ?? [];
}
export async function hasPerm(db: SupabaseClient, p: string): Promise<boolean> {
  const { data } = await db.rpc("has_perm", { p });
  return data === true;
}
export async function recentFailed(db: SupabaseClient, n = 8) {
  return (await listTransactions(db, { status: "failed" }, { pageSize: n })).rows;
}
export async function listProducts(db: SupabaseClient): Promise<Product[]> {
  return unwrap<Product[]>(await db.from("products").select("*").order("name")) ?? [];
}
export async function getReport(db: SupabaseClient, id: string): Promise<ReportRow | null> {
  return unwrap<ReportRow | null>(await db.from("reports").select("*").eq("id", id).maybeSingle());
}
export async function listReports(db: SupabaseClient, limit = 50) {
  return unwrap<Omit<ReportRow, "content">[]>(await db.from("reports").select("id,owner_id,workflow_id,kind,title,period_from,period_to,content_hash,created_at").order("created_at", { ascending: false }).limit(limit)) ?? [];
}
export async function latestReport(db: SupabaseClient): Promise<{ id: string; title: string } | null> {
  const { data } = await db.from("reports").select("id,title").order("created_at", { ascending: false }).limit(1);
  return data?.[0] ?? null;
}
