import type { Json } from "./json.ts";
import { humanReason, inr } from "./format";

/** One-line, human description of a verified step's result (client-safe; mirrors tool.summarize). */
export function stepSummary(tool: string, o: Json): string {
  if (!o) return "";
  switch (tool) {
    case "get_transactions": return `${o.total} matching transaction(s); ${o.rows.length} retrieved.`;
    case "get_transaction_details": return o.explanation?.headline ?? "";
    case "get_product_sales": return `Sales loaded for ${o.metrics.length} product(s).`;
    case "group_transactions": return o.groups.length ? `${o.total} grouped; top: ${humanReason(o.groups[0].key)} (${o.groups[0].count}, ${o.groups[0].pct}%) of ${o.examined} examined.` : `0 matching of ${o.examined} examined.`;
    case "calculate_statistics": return `${o.stats.total} transactions, ${o.stats.failed} failed, net volume ${inr(o.stats.volume_cents)}.`;
    case "compare_products": return `${o.rows.length} products compared${o.missing.length ? `; no sales: ${o.missing.join(", ")}` : ""}.`;
    case "generate_report": return `Saved "${o.title}".`;
    case "export_report": return `${o.format.toUpperCase()} ready (${o.bytes} bytes).`;
    case "flag_transactions": return `${o.count} payment(s) flagged for review.`;
    case "delete_transactions": return `${o.count} payment(s) archived.`;
    case "open_view": return o.title ?? `Opened ${o.href}`;
    default: return "";
  }
}
