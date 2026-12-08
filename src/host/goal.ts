import { z } from "zod";

export const KINDS = ["failure_analysis", "period_report", "compare_products", "investigate_payment", "show_payments", "flag_payments", "delete_payments", "export_report", "unsupported"] as const;
export type Kind = (typeof KINDS)[number];
export const STATUSES = ["succeeded", "failed", "pending", "refunded"] as const;
const PERIOD_RE = /^(today|yesterday|last_7_days|last_30_days|this_month|last_month|\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2})$/;

// Models often emit null / "" for absent fields; treat both as absent.
const dropEmpty = (v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== "" && !(Array.isArray(x) && x.length === 0)))
    : v;

export const GoalSchema = z.preprocess(dropEmpty, z.object({
  kind: z.enum(KINDS),
  period: z.string().regex(PERIOD_RE).optional(),
  status: z.enum(STATUSES).optional(),
  products: z.array(z.string().min(1).max(80)).max(6).optional(),
  payment: z.string().regex(/^TXN-\d{4,}$/i).transform((s) => s.toUpperCase()).optional(),
  note: z.string().max(140).optional(),
  format: z.enum(["csv", "json", "md"]).optional(),
  report: z.string().max(60).optional(),
  reason: z.string().max(300).optional(),
}).strict());
export type Goal = z.infer<typeof GoalSchema>;

/** Documented defaults (docs/ai-orchestration.md §1). Returned as "assumed" so the UI can show them. */
export function applyDefaults(g: Goal): { goal: Goal; assumed: string[] } {
  const goal = { ...g };
  const assumed: string[] = [];
  const set = <K extends keyof Goal>(k: K, v: Goal[K], why: string) => { if (goal[k] === undefined) { goal[k] = v; assumed.push(why); } };
  if (goal.kind === "failure_analysis") { set("status", "failed", "status = failed"); set("period", "today", "period = today"); }
  if (goal.kind === "period_report" || goal.kind === "compare_products") set("period", "last_month", "period = last month");
  if (goal.kind === "export_report") { set("report", "latest", "report = your latest"); set("format", "csv", "format = CSV"); }
  if (goal.kind === "unsupported") set("reason", "The request is outside the supported goals.", "reason");
  return { goal, assumed };
}

export const KIND_LABEL: Record<Kind, string> = {
  failure_analysis: "Failure analysis report", period_report: "Period performance report", compare_products: "Product comparison",
  investigate_payment: "Payment investigation", show_payments: "Show payments", flag_payments: "Flag payments for review",
  delete_payments: "Archive (delete) payments", export_report: "Export report", unsupported: "Unsupported request",
};
