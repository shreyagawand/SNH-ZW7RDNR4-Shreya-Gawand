import { createHash } from "node:crypto";
import { canonical } from "../engine/policy";
import type { Metric } from "./queries";

export type Block =
  | { type: "kpis"; items: { label: string; value: string }[] }
  | { type: "table"; title: string; columns: string[]; rows: (string | number)[][] }
  | { type: "bars"; title: string; items: { label: string; value: number; display: string }[] }
  | { type: "text"; text: string };
export type ReportContent = {
  title: string; kind: string; period: { from: string; to: string; label: string }; generatedAt: string; summary: string; blocks: Block[];
};

import { humanReason, inr, pct } from "../lib/format";
export { humanReason, inr, pct };
export const contentHash = (c: unknown) => createHash("sha256").update(canonical(c)).digest("hex");

type Period = ReportContent["period"];
type Row = { reference: string; status: string; failure_reason: string | null; amount_cents: number; created_at: string; products?: { name: string } | null };

export function failureAnalysis(p: { period: Period; examined: number; total: number; groups: { key: string; count: number; pct: number }[]; examples: Row[]; productLabel?: string }): ReportContent {
  const { examined, total, groups } = p;
  const topN = groups[0]?.count ?? 0;
  const tops = groups.filter((g) => g.count === topN).map((g) => humanReason(g.key));
  const summary = total === 0
    ? `No failed transactions in ${p.period.label} (${examined} transactions examined).`
    : `${total} of ${examined} transactions failed (${pct(total, examined)}%). Most common reason${tops.length > 1 ? "s (tie)" : ""}: ${tops.join(", ")} (${topN} failure(s), ${pct(topN, total)}% of failures).`;
  const blocks: Block[] = [{ type: "kpis", items: [
    { label: "Transactions examined", value: String(examined) }, { label: "Failed", value: String(total) },
    { label: "Failure rate", value: `${pct(total, examined)}%` }, { label: "Top reason", value: total ? tops.join(" / ") : "-" } ] }];
  if (total) {
    blocks.push({ type: "bars", title: "Failures by reason", items: groups.map((g) => ({ label: humanReason(g.key), value: g.count, display: `${g.count} (${g.pct}%)` })) });
    blocks.push({ type: "table", title: "Breakdown by failure reason", columns: ["Reason", "Failures", "Share of failures"], rows: groups.map((g) => [humanReason(g.key), g.count, `${g.pct}%`]) });
    blocks.push({ type: "table", title: "Most recent failed transactions", columns: ["Reference", "Product", "Amount", "Reason", "Time"],
      rows: p.examples.map((e) => [e.reference, e.products?.name ?? "", inr(e.amount_cents), humanReason(e.failure_reason ?? ""), e.created_at]) });
  }
  return { title: `Failure analysis: ${p.period.label}`, kind: "failure_analysis", period: p.period, generatedAt: new Date().toISOString(), summary, blocks };
}

export function periodReport(p: { period: Period; stats: { total: number; succeeded: number; failed: number; pending: number; refunded: number; volume_cents: number }; daily: { day: string; total: number; failed: number }[]; groups: { key: string; count: number; pct: number }[] }): ReportContent {
  const { stats: s } = p;
  const rate = pct(s.succeeded, s.succeeded + s.failed);
  return {
    title: `Performance report: ${p.period.label}`, kind: "period_report", period: p.period, generatedAt: new Date().toISOString(),
    summary: s.total ? `${s.total} transactions; ${s.succeeded} succeeded, ${s.failed} failed (success rate ${rate}%). Net volume ${inr(s.volume_cents)}.` : `No transactions in ${p.period.label}.`,
    blocks: [
      { type: "kpis", items: [{ label: "Transactions", value: String(s.total) }, { label: "Success rate", value: `${rate}%` }, { label: "Failed", value: String(s.failed) }, { label: "Net volume (succeeded)", value: inr(s.volume_cents) }] },
      { type: "table", title: "Status summary", columns: ["Status", "Count"], rows: [["succeeded", s.succeeded], ["failed", s.failed], ["pending", s.pending], ["refunded", s.refunded]] },
      { type: "bars", title: "Transactions per day", items: p.daily.map((d) => ({ label: d.day, value: d.total, display: `${d.total} (${d.failed} failed)` })) },
      { type: "table", title: "Failure reasons", columns: ["Reason", "Failures", "Share of failures"], rows: p.groups.map((g) => [humanReason(g.key), g.count, `${g.pct}%`]) },
    ],
  };
}

export type Comparison = { rows: (Metric & { aov_cents: number })[]; missing: string[] };
export function compareMetrics(metrics: Metric[]): Comparison {
  return { rows: metrics.map((m) => ({ ...m, aov_cents: m.orders ? Math.round((m.gross_cents - m.discount_cents) / m.orders) : 0 })), missing: metrics.filter((m) => m.orders === 0).map((m) => m.name) };
}
export function productComparison(p: { period: Period; cmp: Comparison }): ReportContent {
  const { rows, missing } = p.cmp;
  const best = [...rows].sort((a, b) => b.net_cents - a.net_cents)[0];
  const cols = ["Metric", ...rows.map((r) => r.name)];
  const line = (label: string, f: (r: (typeof rows)[number]) => string | number): (string | number)[] => [label, ...rows.map(f)];
  return {
    title: `Product comparison: ${p.period.label}`, kind: "product_comparison", period: p.period, generatedAt: new Date().toISOString(),
    summary: best && best.net_cents > 0 ? `${best.name} led on net sales (${inr(best.net_cents)}).${missing.length ? ` No sales data for: ${missing.join(", ")}.` : ""}` : `No sales in ${p.period.label} for the selected products.`,
    blocks: [
      { type: "table", title: "Metrics", columns: cols, rows: [
        line("Units sold", (r) => r.units), line("Orders", (r) => r.orders), line("Gross sales", (r) => inr(r.gross_cents)),
        line("Discounts", (r) => inr(r.discount_cents)), line("Refunded", (r) => inr(r.refunded_cents)), line("Net sales", (r) => inr(r.net_cents)),
        line("Avg order value (net)", (r) => (r.orders ? inr(r.aov_cents) : "-")), line("Failed payments", (r) => r.failed_count) ] },
      { type: "bars", title: "Net sales", items: rows.map((r) => ({ label: r.name, value: r.net_cents, display: inr(r.net_cents) })) },
      { type: "text", text: "Definitions: units = quantity on succeeded transactions; orders = succeeded transactions; gross = succeeded amount; net = gross − discounts − refunded amounts; average order value = (gross − discounts) ÷ orders." },
    ],
  };
}

// ---- exports ----
const cell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula-injection guard
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(c: ReportContent): string {
  const out: string[] = [cell(c.title), cell(c.summary), ""];
  for (const b of c.blocks) {
    if (b.type === "kpis") { out.push("Metric,Value", ...b.items.map((i) => `${cell(i.label)},${cell(i.value)}`), ""); }
    if (b.type === "table") { out.push(cell(b.title), b.columns.map(cell).join(","), ...b.rows.map((r) => r.map(cell).join(",")), ""); }
  }
  return out.join("\n");
}
export function toMarkdown(c: ReportContent): string {
  const out: string[] = [`# ${c.title}`, "", c.summary, ""];
  for (const b of c.blocks) {
    if (b.type === "kpis") out.push(...b.items.map((i) => `- **${i.label}:** ${i.value}`), "");
    if (b.type === "table") out.push(`## ${b.title}`, "", `| ${b.columns.join(" | ")} |`, `|${b.columns.map(() => "---").join("|")}|`, ...b.rows.map((r) => `| ${r.join(" | ")} |`), "");
    if (b.type === "bars") out.push(`## ${b.title}`, "", ...b.items.map((i) => `- ${i.label}: ${i.display}`), "");
    if (b.type === "text") out.push(b.text, "");
  }
  return out.join("\n");
}
export const FORMATS = { csv: { mime: "text/csv", render: toCsv }, json: { mime: "application/json", render: (c: ReportContent) => JSON.stringify(c, null, 2) }, md: { mime: "text/markdown", render: toMarkdown } } as const;
export type Format = keyof typeof FORMATS;
