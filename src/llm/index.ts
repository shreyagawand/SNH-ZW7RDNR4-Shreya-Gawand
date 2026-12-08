import { GoalSchema, type Goal } from "../host/goal";
import { env } from "../lib/env";
import { parseOffline } from "./offline";
import { buildPrompt, type PromptCtx } from "./prompt";
import { PROVIDERS, type Provider } from "./providers";

export type Interpretation = { goal: Goal; provider: string; model: string; latencyMs: number; attempts: { provider: string; ok: boolean; error?: string }[] };
const TIMEOUT_MS = 20_000;

async function callOnce(p: Provider, system: string, user: string) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try { return await p.call(system, user, ac.signal); } finally { clearTimeout(t); }
}

/**
 * Text → validated goal. Provider chain with one schema-repair retry per provider, then the deterministic parser.
 * Model output is untrusted: it must pass GoalSchema before anything else sees it.
 * Spec: docs/ai-orchestration.md §4.
 */
export async function interpret(text: string, ctx: PromptCtx, providers: Record<string, Provider> = PROVIDERS, order: string[] = env.providers): Promise<Interpretation> {
  const t0 = Date.now(), attempts: Interpretation["attempts"] = [];
  const { system, wrap } = buildPrompt(ctx);
  for (const name of order) {
    if (name === "offline") break;
    const p = providers[name];
    if (!p?.configured()) continue;
    let user = wrap(text);
    for (let round = 0; round < 2; round++) {
      try {
        const parsed = GoalSchema.safeParse(JSON.parse(await callOnce(p, system, user)));
        if (parsed.success) { attempts.push({ provider: name, ok: true }); return { goal: parsed.data, provider: name, model: p.model, latencyMs: Date.now() - t0, attempts }; }
        attempts.push({ provider: name, ok: false, error: "schema validation failed" });
        user = `${wrap(text)}\n\nYour previous JSON was invalid: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300)}. Return a corrected JSON object only.`;
      } catch (e) {
        attempts.push({ provider: name, ok: false, error: String((e as Error).message).slice(0, 120) });
        break; // network / HTTP / JSON errors → next provider
      }
    }
  }
  const goal = GoalSchema.parse(parseOffline(text, { productNames: ctx.productNames }));
  attempts.push({ provider: "offline", ok: true });
  return { goal, provider: "offline", model: "rules-v1", latencyMs: Date.now() - t0, attempts };
}
