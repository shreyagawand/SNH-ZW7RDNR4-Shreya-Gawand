import { createHash } from "node:crypto";
import type { Action, Fact } from "../engine/types";
import { canonical } from "../engine/policy";
import type { Filters } from "./queries";
import { filtersOf, type Spec } from "./resolve";
import { registry } from "./tools";

export type Inst = { initial: Fact[]; targets: Fact[]; agent: Action[]; human: Action[]; humanInitial: Fact[]; humanTargets: Fact[] };
const sh = (v: unknown) => createHash("sha1").update(canonical(v)).digest("hex").slice(0, 8);
const RISK_EPS = { read: 0, write: 0.01, destructive: 0.02 };

let n = 0;
const A = (tool: string, label: string, input: unknown, pre: Fact[] = [], eff?: Fact[]): Action =>
  ({ id: `a${n++}`, tool, label, input, pre, eff: eff ?? [`${tool}:${sh(input)}`], cost: 1 + RISK_EPS[registry[tool].risk] });
const H = (label: string, cost: number, pre: Fact[], eff: Fact[]): Action => ({ id: `h${n++}`, tool: "ui", label, input: {}, pre, eff, cost });
const NAV: Record<string, string> = { "/payments": "Payments", "/reports/new": "Reports → New report", "/reports": "Reports" };
const nav = (route: string) => H(`Open ${NAV[route]} from the sidebar`, 1, [], [`route:${route}`]);

/**
 * Goal spec → candidate actions. `agent` are the platform's tool steps (cost 1 each, tiny risk tie-break);
 * `human` are the real UI affordances a person would use (cost = interactions). The planner searches both.
 * Spec: docs/ai-orchestration.md §8.
 */
export function instantiate(s: Spec, route: string): Inst {
  const initial = [`route:${route}`];
  const f: Filters = filtersOf(s);
  const per = s.period, pids = s.products.map((p) => p.id);
  const pLabel = per?.label ?? "";
  const out = (x: Partial<Inst>): Inst => ({ initial, targets: [], agent: [], human: [], humanInitial: initial, humanTargets: [], ...x });

  // report-producing goals share a shape: [data steps] → generate_report → open_view (+ export)
  const reportGoal = (kind: "failure_analysis" | "period_report" | "product_comparison", data: Action[], humanForm: Action[]) => {
    const rep = A("generate_report", `Create and save the ${kind.replace("_", " ")} report`, { kind, period: { from: per!.from, to: per!.to, label: per!.label }, ...(pids.length ? { productIds: pids } : {}) }, data.map((d) => d.eff[0]));
    const view = A("open_view", "Open the report in the app", { to: "report" }, [rep.eff[0]], [`view:${rep.eff[0]}`]);
    const agent = [...data, rep, view], targets = [view.eff[0]];
    const human: Action[] = [nav("/reports/new")];
    const fields = [...humanForm];
    human.push(...fields, H("Submit the report form", 1, ["route:/reports/new", ...fields.flatMap((x) => x.eff)], [rep.eff[0], view.eff[0]]));
    if (s.exportAfter) {
      const exp = A("export_report", `Prepare the ${s.exportAfter.toUpperCase()} export`, { format: s.exportAfter }, [rep.eff[0]]);
      agent.push(exp); targets.push(exp.eff[0]);
      human.push(H("Click Export on the report page", 2, [view.eff[0]], [exp.eff[0]]));
      return out({ agent, targets, human, humanTargets: [view.eff[0], exp.eff[0]] });
    }
    return out({ agent, targets, human, humanTargets: [view.eff[0]] });
  };
  const form = (what: string, clicks: number) => H(`Set ${what} in the report form`, clicks, ["route:/reports/new"], [`form:${what}`]);

  switch (s.kind) {
    case "failure_analysis": {
      const get = A("get_transactions", `Retrieve the 10 most recent failed transactions (${pLabel})`, { filters: f, limit: 10 });
      const grp = A("group_transactions", "Group failed transactions by failure reason (counts and %)", { filters: f, field: "failure_reason" });
      return reportGoal("failure_analysis", [get, grp], [form("report type", 2), form("period", 2), ...(pids.length ? [form("product", 2)] : [])]);
    }
    case "period_report": {
      const stats = A("calculate_statistics", `Calculate statistics (${pLabel})`, { from: per!.from, to: per!.to });
      const grp = A("group_transactions", "Group failed transactions by failure reason", { filters: { status: "failed", from: per!.from, to: per!.to }, field: "failure_reason" });
      return reportGoal("period_report", [stats, grp], [form("report type", 2), form("period", 2)]);
    }
    case "compare_products": {
      const sales = A("get_product_sales", `Retrieve sales for ${s.products.map((p) => p.name).join(", ")} (${pLabel})`, { from: per!.from, to: per!.to, productIds: pids });
      const cmp = A("compare_products", "Compute comparable metrics", { from: per!.from, to: per!.to, productIds: pids }, [sales.eff[0]]);
      return reportGoal("product_comparison", [sales, cmp], [form("report type", 2), form("products", pids.length + 1), form("period", 2)]);
    }
    case "investigate_payment": {
      const ref = s.payment!;
      const get = A("get_transaction_details", `Retrieve payment ${ref} with its event timeline and explain the failure`, { ref });
      const view = A("open_view", `Open payment ${ref}`, { to: "payment", ref }, [get.eff[0]], [`view:payment:${ref}`]);
      const search = H(`Search for ${ref} on the Payments page`, 2, ["route:/payments"], [`search:${ref}`]);
      const open = H("Open the payment from the results", 1, [`search:${ref}`], [view.eff[0]]);
      return out({ agent: [get, view], targets: [get.eff[0], view.eff[0]], human: [nav("/payments"), search, open], humanTargets: [view.eff[0]], humanInitial: route === `/payments/${ref}` ? [...initial, view.eff[0]] : initial });
    }
    case "show_payments": {
      const v = { to: "payments" as const, ...(s.status && { status: s.status }), ...(per && { period: per.spec }), ...(pids[0] && { productId: pids[0] }) };
      const view = A("open_view", "Open the Payments screen with these filters applied", v, [], [`view:payments:${sh(v)}`]);
      const set = [...(s.status ? [H("Set the status filter", 2, ["route:/payments"], [`filter:status`])] : []), ...(per ? [H("Set the period filter", 2, ["route:/payments"], [`filter:period`])] : []), ...(pids[0] ? [H("Set the product filter", 2, ["route:/payments"], [`filter:product`])] : [])];
      return out({ agent: [view], targets: [view.eff[0]], human: [nav("/payments"), ...set, H("Results update", 0, ["route:/payments", ...set.flatMap((x) => x.eff)], [view.eff[0]])], humanTargets: [view.eff[0]] });
    }
    case "flag_payments":
    case "delete_payments": {
      const del = s.kind === "delete_payments";
      const act = A(del ? "delete_transactions" : "flag_transactions", `${del ? "Archive" : "Flag"} ${s.scope} matching payment(s)`, del ? { filters: f } : { filters: f, note: s.note ?? "Flagged for review" });
      const v = { to: "payments" as const, ...(s.status && { status: s.status }), ...(per && { period: per.spec }), ...(pids[0] && { productId: pids[0] }), ...(del ? {} : { flagged: true }) };
      const view = A("open_view", del ? "Open the Payments screen (archived rows are gone)" : "Open the flagged payments", v, [act.eff[0]], [`view:payments:${sh(v)}`]);
      return out({ agent: [act, view], targets: [view.eff[0]] }); // no manual equivalent exists in the UI
    }
    case "export_report": {
      const exp = A("export_report", `Prepare the ${s.format!.toUpperCase()} export`, { reportId: s.reportId, format: s.format });
      const view = `view:report:${s.reportId}`;
      return out({ agent: [exp], targets: [exp.eff[0]], human: [nav("/reports"), H("Open the report", 1, ["route:/reports"], [view]), H("Click Export on the report page", 2, [view], [exp.eff[0]])], humanTargets: [exp.eff[0]] });
    }
  }
}
