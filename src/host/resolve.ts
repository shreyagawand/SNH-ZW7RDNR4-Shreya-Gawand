import type { SupabaseClient } from "@supabase/supabase-js";
import type { ErrorCode } from "../engine/types";
import { resolvePeriod } from "../lib/time";
import { KIND_LABEL, applyDefaults, type Goal, type Kind } from "./goal";
import { countTx, getReport, getTxByRef, latestReport, listProducts, recentFailed, type Filters, type Product } from "./queries";
import { humanReason, inr, type Format } from "./report";

export type Clarification = { field: "payment" | "products"; question: string; options: { value: string; label: string }[]; multiple: boolean; min?: number };
export type Spec = {
  kind: Exclude<Kind, "unsupported">;
  period?: { from: string; to: string; label: string; spec: string };
  status?: "succeeded" | "failed" | "pending" | "refunded";
  products: Product[];
  payment?: string;
  note?: string;
  exportAfter?: Format;
  format?: Format;
  reportId?: string;
  scope?: number;
};
export type Resolution =
  | { type: "ok"; spec: Spec; assumed: string[]; interpretation: string[] }
  | { type: "clarify"; clarification: Clarification; assumed: string[] }
  | { type: "fail"; code: ErrorCode; message: string; source?: "ui_context" };

const MAX_SCOPE = 500;
export const paymentFromRoute = (route: string) => /^\/payments\/(TXN-\d{4,})$/.exec(route)?.[1];

/** Matches user-written names / SKUs / ids to products; ambiguous or unknown names are reported, never guessed. */
export function matchProducts(names: string[], products: Product[]) {
  const matched = new Map<string, Product>(), unresolved: string[] = [];
  for (const raw of names) {
    const n = raw.trim().toLowerCase();
    const exact = products.filter((p) => [p.id, p.sku, p.name].some((x) => x.toLowerCase() === n));
    const part = products.filter((p) => p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase()));
    const hit = exact.length === 1 ? exact : part.length === 1 ? part : [];
    if (hit.length === 1) matched.set(hit[0].id, hit[0]); else unresolved.push(raw);
  }
  return { matched: [...matched.values()], unresolved };
}

export function filtersOf(s: Spec): Filters {
  return { status: s.status, from: s.period && new Date(s.period.from).toISOString(), to: s.period && new Date(s.period.to).toISOString(), productIds: s.products.length ? s.products.map((p) => p.id) : undefined };
}

export async function resolveGoal(raw: Goal, c: { db: SupabaseClient; now: Date; tz: string; route: string }): Promise<Resolution> {
  const { goal, assumed } = applyDefaults(raw);
  if (goal.kind === "unsupported") return { type: "fail", code: "UNSUPPORTED_INTENT", message: goal.reason ?? "Unsupported request." };
  const kind = goal.kind;
  const products = await listProducts(c.db);
  const spec: Spec = { kind, products: [], status: goal.status, note: goal.note, payment: goal.payment };
  if (goal.period) {
    try { spec.period = { ...(() => { const p = resolvePeriod(goal.period!, c.now, c.tz); return { from: p.from.toISOString(), to: p.to.toISOString(), label: p.label }; })(), spec: goal.period }; }
    catch (e) { return { type: "fail", code: "VALIDATION_FAILED", message: (e as Error).message }; }
  }

  // products
  const { matched, unresolved } = matchProducts(goal.products ?? [], products);
  const needsProducts = kind === "compare_products";
  const singleProduct = ["failure_analysis", "show_payments", "flag_payments", "delete_payments"].includes(kind);
  if (needsProducts && (matched.length < 2 || unresolved.length)) {
    return { type: "clarify", assumed, clarification: { field: "products", question: unresolved.length ? `I could not match ${unresolved.map((u) => `"${u}"`).join(", ")}. Which products should be compared?` : "Which products should be compared? Pick at least two.", options: products.map((p) => ({ value: p.id, label: p.name })), multiple: true, min: 2 } };
  }
  if (singleProduct && (unresolved.length || matched.length > 1)) {
    return { type: "clarify", assumed, clarification: { field: "products", question: "Which product do you mean?", options: (matched.length > 1 ? matched : products).map((p) => ({ value: p.id, label: p.name })), multiple: false } };
  }
  spec.products = matched;

  if (kind === "failure_analysis") spec.status = "failed";
  if (goal.format && ["failure_analysis", "period_report", "compare_products"].includes(kind)) spec.exportAfter = goal.format;

  if (kind === "investigate_payment") {
    const fromUi = !goal.payment ? paymentFromRoute(c.route) : undefined;
    const ref = goal.payment ?? fromUi;
    if (!ref) {
      const rows = await recentFailed(c.db, 8);
      if (!rows.length) return { type: "fail", code: "NO_MATCHING_DATA", message: "There are no failed payments visible to you." };
      return { type: "clarify", assumed, clarification: { field: "payment", question: "Which payment do you mean?", multiple: false, options: rows.map((t) => ({ value: t.reference, label: `${t.reference} · ${inr(t.amount_cents)} · ${humanReason(t.failure_reason ?? "")} · ${new Date(t.created_at).toLocaleString("en-IN", { timeZone: c.tz })}` })) } };
    }
    if (!(await getTxByRef(c.db, ref))) return { type: "fail", code: "NOT_FOUND", message: `No payment ${ref} is visible to you.`, source: fromUi ? "ui_context" : undefined };
    spec.payment = ref;
  }

  if (kind === "flag_payments" || kind === "delete_payments") {
    if (kind === "delete_payments" && !spec.status) return { type: "fail", code: "UNSUPPORTED_INTENT", message: "Refusing to delete without a status scope (for example: failed). Please say which transactions." };
    spec.scope = await countTx(c.db, filtersOf(spec));
    if (!spec.scope) return { type: "fail", code: "NO_MATCHING_DATA", message: "No payments match that scope." };
    if (spec.scope > MAX_SCOPE) return { type: "fail", code: "VALIDATION_FAILED", message: `That scope is too broad (${spec.scope} records; limit ${MAX_SCOPE}). Narrow it by period or product.` };
  }

  if (kind === "export_report") {
    spec.format = goal.format ?? "csv";
    const wanted = goal.report && goal.report !== "latest" ? goal.report : undefined;
    const r = wanted && /^[0-9a-f-]{36}$/.test(wanted) ? await getReport(c.db, wanted) : await latestReport(c.db);
    if (!r) return { type: "fail", code: "NO_MATCHING_DATA", message: "There is no report to export yet." };
    spec.reportId = r.id;
  }

  const interpretation = [
    `Goal: ${KIND_LABEL[kind]}`,
    ...(spec.period ? [`Period: ${spec.period.label}`] : []),
    ...(spec.status ? [`Status: ${spec.status}`] : []),
    ...(spec.products.length ? [`Products: ${spec.products.map((p) => p.name).join(", ")}`] : []),
    ...(spec.payment ? [`Payment: ${spec.payment}`] : []),
    ...(spec.scope !== undefined ? [`Scope: ${spec.scope} record(s)`] : []),
    ...(spec.exportAfter || spec.format ? [`Export format: ${(spec.exportAfter ?? spec.format)!.toUpperCase()}`] : []),
  ];
  return { type: "ok", spec, assumed, interpretation };
}

/** Applies a clarification answer; answers must be one of the offered options. */
export function applyAnswer(goal: Goal, c: Clarification, answer: string[]): Goal {
  const allowed = new Set(c.options.map((o) => o.value));
  if (!answer.length || answer.some((a) => !allowed.has(a)) || (!c.multiple && answer.length !== 1) || answer.length < (c.min ?? 1)) throw new Error("Answer is not one of the offered options.");
  return c.field === "payment" ? { ...goal, payment: answer[0] } : { ...goal, products: answer };
}
