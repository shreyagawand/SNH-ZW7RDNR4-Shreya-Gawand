import type { Json } from "../src/lib/json.ts";
// Deterministic, date-relative demo data. See docs/database-design.md "Seed data".
import { adminClient } from "../src/lib/supabase.ts";
import { env } from "../src/lib/env.ts";
import { localMidnight, localYmd } from "../src/lib/time.ts";

const admin = adminClient();
const PASSWORD = "AccessFlow-demo-1";
const USERS = [
  { email: "viewer@accessflow.test", name: "Vera Viewer", role: "viewer" },
  { email: "analyst@accessflow.test", name: "Anil Analyst", role: "analyst" },
  { email: "admin@accessflow.test", name: "Asha Admin", role: "admin" },
  { email: "admin2@accessflow.test", name: "Arjun Admin", role: "admin" },
];
const PRODUCTS = [
  { sku: "AUR-HP", name: "Aurora Headphones", category: "Audio", unit_price_cents: 499900, w: 30 },
  { sku: "NMB-SP", name: "Nimbus Speaker", category: "Audio", unit_price_cents: 349900, w: 22 },
  { sku: "PLS-WT", name: "Pulse Watch", category: "Wearables", unit_price_cents: 799900, w: 12 },
  { sku: "ORB-CH", name: "Orbit Charger", category: "Accessories", unit_price_cents: 149900, w: 15 },
  { sku: "LMN-LP", name: "Lumen Lamp", category: "Home", unit_price_cents: 249900, w: 10 },
  { sku: "DRF-BP", name: "Drift Backpack", category: "Accessories", unit_price_cents: 189900, w: 11 },
];
const REASONS: Record<string, { code: string; msg: string; w: number }> = {
  insufficient_funds: { code: "51", msg: "Issuer response 51: insufficient funds", w: 35 },
  card_declined: { code: "05", msg: "Issuer response 05: do not honor", w: 25 },
  gateway_timeout: { code: "GW_TIMEOUT", msg: "Gateway timed out after 30000ms waiting for issuer", w: 15 },
  issuer_unavailable: { code: "91", msg: "Issuer response 91: issuer or switch inoperative", w: 10 },
  fraud_suspected: { code: "59", msg: "Risk engine score 0.93 exceeded threshold", w: 8 },
  expired_card: { code: "54", msg: "Issuer response 54: expired card", w: 7 },
};
const TODAY_FAILS = [..."aaaa"].map(() => "insufficient_funds").concat(["card_declined", "card_declined", "gateway_timeout", "gateway_timeout", "issuer_unavailable"]);

function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry32(42);
const pick = <T extends { w: number }>(xs: T[]) => { let r = rng() * xs.reduce((a, x) => a + x.w, 0); for (const x of xs) if ((r -= x.w) < 0) return x; return xs[0]; };
const chunks = <T>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const ok = (r: Json): Json => { if (r.error) throw new Error(r.error.message); return r.data; };

async function users() {
  const existing = ok(await admin.auth.admin.listUsers({ perPage: 200 })) as Json;
  for (const u of USERS) {
    let id = existing.users.find((x: Json) => x.email === u.email)?.id;
    if (!id) id = ok(await admin.auth.admin.createUser({ email: u.email, password: PASSWORD, email_confirm: true })).user.id;
    ok(await admin.from("profiles").upsert({ id, name: u.name, role: u.role }));
  }
}

async function main() {
  await users();
  ok(await admin.from("products").upsert(PRODUCTS.map((p) => ({ sku: p.sku, name: p.name, category: p.category, unit_price_cents: p.unit_price_cents })), { onConflict: "sku" }));
  const prods = ok(await admin.from("products").select("id,sku,unit_price_cents")) as Json[];
  const withW = prods.map((p) => ({ ...p, w: PRODUCTS.find((x) => x.sku === p.sku)!.w }));
  ok(await admin.from("transactions").delete().neq("id", "00000000-0000-0000-0000-000000000000"));

  const now = new Date(), { y, m, d } = localYmd(now, env.tz);
  const txs: Json[] = [];
  for (let back = 0; back < 60; back++) {
    const start = localMidnight(y, m, d - back, env.tz).getTime();
    const end = back === 0 ? now.getTime() - 60_000 : localMidnight(y, m, d - back + 1, env.tz).getTime();
    const n = back === 0 ? 40 : 35 + Math.floor(rng() * 11);
    const fails = back === 0 ? [...TODAY_FAILS] : [];
    for (let i = 0; i < n; i++) {
      let status = "succeeded", reason: string | null = null;
      if (back === 0) {
        if (i < 9) { status = "failed"; reason = fails[i]; } else if (i < 11) status = "pending"; else if (i === 11) status = "refunded";
      } else {
        const r = rng();
        if (r < 0.14) { status = "failed"; reason = pick(Object.entries(REASONS).map(([k, v]) => ({ k, w: v.w }))).k; } else if (r < 0.17) status = "refunded";
      }
      const p = pick(withW), qty = 1 + Math.floor(rng() * 3), amount = p.unit_price_cents * qty;
      const ts = new Date(start + Math.floor(rng() * Math.max(end - start, 60_000)));
      txs.push({
        status, qty, amount, ts, product_id: p.id, discount: rng() < 0.2 ? Math.round((amount * (0.05 + rng() * 0.1)) / 100) * 100 : 0,
        reason, customer_ref: `cust_${Math.floor(rng() * 65536).toString(16).padStart(4, "0")}`,
      });
    }
  }
  txs.sort((a, b) => a.ts - b.ts);
  const rows = txs.map((t, i) => ({
    reference: `TXN-${100000 + i}`, amount_cents: t.amount, discount_cents: t.discount, quantity: t.qty, currency: "INR", status: t.status,
    failure_code: t.reason ? REASONS[t.reason].code : null, failure_reason: t.reason, product_id: t.product_id, customer_ref: t.customer_ref,
    created_at: t.ts.toISOString(),
  }));
  const inserted: { id: string; reference: string }[] = [];
  for (const c of chunks(rows, 500)) inserted.push(...(ok(await admin.from("transactions").insert(c).select("id,reference")) as Json[]));
  const idByRef = new Map(inserted.map((r) => [r.reference, r.id]));
  const events: Json[] = [];
  rows.forEach((r) => {
    const id = idByRef.get(r.reference), t0 = new Date(r.created_at).getTime(), at = (s: number) => new Date(Math.min(t0 + s * 1000, now.getTime())).toISOString();
    events.push({ transaction_id: id, type: "created", gateway_message: null, created_at: at(0) }, { transaction_id: id, type: "authorization_attempted", gateway_message: "Authorization request sent to issuer", created_at: at(1) });
    if (r.status === "failed") events.push({ transaction_id: id, type: "authorization_failed", gateway_message: REASONS[r.failure_reason!].msg, created_at: at(2) });
    if (r.status === "succeeded" || r.status === "refunded") events.push({ transaction_id: id, type: "captured", gateway_message: "Captured", created_at: at(2) });
    if (r.status === "refunded") events.push({ transaction_id: id, type: "refunded", gateway_message: "Refund issued to original payment method", created_at: at(3600) });
  });
  for (const c of chunks(events, 1000)) ok(await admin.from("transaction_events").insert(c));

  const today = localMidnight(y, m, d, env.tz).toISOString();
  const { count: todayTotal } = await admin.from("transactions").select("id", { count: "exact", head: true }).gte("created_at", today);
  const { count: todayFailed } = await admin.from("transactions").select("id", { count: "exact", head: true }).gte("created_at", today).eq("status", "failed");
  console.log(`Seeded ${rows.length} transactions, ${events.length} events, ${prods.length} products, ${USERS.length} users. Today: ${todayTotal} transactions, ${todayFailed} failed.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
