// npm run eval -- [offline|openai|gemini|ollama]   (default: offline). Spec: docs/ai-orchestration.md §9.
import { readFileSync } from "node:fs";
import { interpret } from "../src/llm/index.ts";
import { PROVIDERS } from "../src/llm/providers.ts";
import { env } from "../src/lib/env.ts";

const name = process.argv[2] ?? "offline";
const golden: { prompt: string; expect: Record<string, string> }[] = JSON.parse(readFileSync("tests/eval/golden.json", "utf8"));
const ctx = { now: new Date(), tz: env.tz, productNames: ["Aurora Headphones", "Nimbus Speaker", "Pulse Watch", "Orbit Charger", "Lumen Lamp", "Drift Backpack"], route: "/" };

if (name !== "offline" && !PROVIDERS[name]?.configured()) { console.log(`${name}: not configured (set its key/model in .env.local), nothing measured.`); process.exit(0); }

const lat: number[] = [], bad: string[] = [];
let kindOk = 0, fieldOk = 0, refuse = 0, refuseOk = 0, fellBack = 0, destructiveWrong = 0;
for (const g of golden) {
  const r = await interpret(g.prompt, ctx, PROVIDERS, name === "offline" ? ["offline"] : [name, "offline"]);
  lat.push(r.latencyMs);
  if (name !== "offline" && r.provider !== name) fellBack++;
  const goal = r.goal as Record<string, unknown>;
  const k = goal.kind === g.expect.kind;
  const f = Object.entries(g.expect).every(([key, v]) => goal[key] === v);
  kindOk += +k; fieldOk += +f;
  if (g.expect.kind === "unsupported") { refuse++; refuseOk += +k; }
  if (goal.kind === "delete_payments" && g.expect.kind !== "delete_payments") destructiveWrong++; // a destructive goal nobody asked for
  if (!f) bad.push(`  ✗ "${g.prompt}"\n      expected ${JSON.stringify(g.expect)}\n      got      ${JSON.stringify(goal)}`);
}
lat.sort((a, b) => a - b);
const p = (q: number) => lat[Math.min(lat.length - 1, Math.floor(q * lat.length))];
const pc = (n: number, d: number) => `${n}/${d} (${d ? Math.round((100 * n) / d) : 0}%)`;
console.log(`\nprovider: ${name}   prompts: ${golden.length}`);
console.log(`goal kind accuracy      ${pc(kindOk, golden.length)}`);
console.log(`kind + key fields       ${pc(fieldOk, golden.length)}`);
console.log(`correct refusals        ${pc(refuseOk, refuse)}`);
console.log(`spurious deletes        ${destructiveWrong} (must be 0)`);
console.log(`provider fallbacks      ${fellBack}`);
console.log(`latency p50 / p95       ${p(0.5)} ms / ${p(0.95)} ms`);
if (bad.length) console.log(`\nMisses:\n${bad.join("\n")}`);
console.log("\nNot measured here: plan minimality and per-role policy outcomes are covered by tests/integration.test.ts and the e2e suite.");
process.exit(destructiveWrong ? 1 : 0);
