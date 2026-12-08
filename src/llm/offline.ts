import type { Goal } from "../host/goal";

/** Deterministic fallback parser (docs/ai-orchestration.md §5). Same output shape as an LLM result. */
export function parseOffline(text: string, o: { productNames: string[] }): Goal {
  const t = text.toLowerCase();
  const has = (re: RegExp) => re.test(t);
  const payment = /txn-\d{4,}/i.exec(text)?.[0].toUpperCase();
  const period =
    /(\d{4}-\d{2}-\d{2})\s*(?:\.\.|to|-|through)\s*(\d{4}-\d{2}-\d{2})/.exec(t)?.slice(1, 3).join("..") ??
    (has(/yesterday/) ? "yesterday" : has(/last (7|seven) days|past week|last week/) ? "last_7_days" : has(/last (30|thirty) days|past month/) ? "last_30_days"
      : has(/last month|previous month/) ? "last_month" : has(/this month|month to date/) ? "this_month" : has(/today|so far/) ? "today" : undefined);
  const status = has(/\bfail/) ? "failed" : has(/\brefund/) ? "refunded" : has(/\bpending/) ? "pending" : has(/\bsuccess/) ? "succeeded" : undefined;
  const format = has(/\bjson\b/) ? "json" : has(/\bmarkdown\b|\bmd\b/) ? "md" : has(/\bcsv\b|excel|spreadsheet/) ? "csv" : undefined;
  const products = o.productNames.filter((n) => t.includes(n.toLowerCase()));
  const payWord = /payment|transaction/;
  const base = { period, status } as Partial<Goal>;
  const clean = (g: Goal): Goal => Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as Goal;

  if (has(/delete|remove|archive/) && has(payWord)) return clean({ kind: "delete_payments", ...base, products: products.slice(0, 1) });
  if (has(/\bflag\b|mark .*review|for review/) && has(payWord)) return clean({ kind: "flag_payments", ...base, products: products.slice(0, 1), note: "Flagged for review" });
  if (has(/export|download/) && !has(/compar|monthly|performance report|\bfail/)) return clean({ kind: "export_report", format: format ?? "csv", report: "latest" });
  if (has(/compar/)) return clean({ kind: "compare_products", period, products, format });
  if (has(/\bwhy\b|reason for|investigat|what happened/) && !has(/payments|transactions/) && (has(payWord) || payment || has(/\bthis\b/))) return clean({ kind: "investigate_payment", payment });
  if (has(/monthly|performance report|report.*(last|this) month|(last|this) month.*report/) && !has(/fail/)) return clean({ kind: "period_report", period, format });
  if (has(/\bfail/) && has(/report|analy|common|reason|prepare|summar/)) return clean({ kind: "failure_analysis", period, status: "failed", products: products.slice(0, 1), format });
  if (has(/show|list|open|view|find|display|see|get/) && has(payWord)) return clean({ kind: "show_payments", ...base, products: products.slice(0, 1) });
  return { kind: "unsupported", reason: "I can analyse, report on, compare, flag or export payments and products. That request is outside those goals." };
}
