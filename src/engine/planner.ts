import type { Action, Fact } from "./types";

export type PlanStep = { action: Action; deps: number[] };
export type PlanResult = { steps: PlanStep[]; cost: number };

/**
 * Dijkstra over states = sets of facts. An action applies when pre ⊆ state and adds eff.
 * Returns the minimum-cost action sequence reaching all targets, or null.
 * ponytail: linear-scan frontier; fine for ≈20 actions, swap in a heap if graphs grow.
 */
export function plan(initial: Fact[], targets: Fact[], actions: Action[], cap = 50_000): PlanResult | null {
  const key = (s: Set<Fact>) => [...s].sort().join("\n");
  type Node = { state: Set<Fact>; cost: number; path: Action[] };
  const start: Node = { state: new Set(initial), cost: 0, path: [] };
  const best = new Map<string, number>([[key(start.state), 0]]);
  const open: Node[] = [start];
  let visited = 0;
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const a = open[i], b = open[bi];
      if (a.cost < b.cost - 1e-9 || (Math.abs(a.cost - b.cost) < 1e-9 && a.path.length < b.path.length)) bi = i;
    }
    const node = open.splice(bi, 1)[0];
    if (node.cost > (best.get(key(node.state)) ?? Infinity) + 1e-9) continue;
    if (targets.every((t) => node.state.has(t))) return { steps: withDeps(initial, node.path), cost: Math.round(node.cost * 1000) / 1000 };
    if (++visited > cap) return null;
    for (const a of actions) {
      if (!a.pre.every((f) => node.state.has(f)) || a.eff.every((f) => node.state.has(f))) continue;
      const next = new Set(node.state);
      a.eff.forEach((f) => next.add(f));
      const cost = node.cost + a.cost, k = key(next);
      if (cost < (best.get(k) ?? Infinity) - 1e-9) {
        best.set(k, cost);
        open.push({ state: next, cost, path: [...node.path, a] });
      }
    }
  }
  return null;
}

/** Step j depends on the latest earlier step that produced a fact in j.pre. */
function withDeps(initial: Fact[], path: Action[]): PlanStep[] {
  const init = new Set(initial);
  return path.map((action, j) => {
    const deps = new Set<number>();
    for (const f of action.pre) {
      if (init.has(f)) continue;
      for (let i = j - 1; i >= 0; i--) if (path[i].eff.includes(f)) { deps.add(i); break; }
    }
    return { action, deps: [...deps].sort((a, b) => a - b) };
  });
}
