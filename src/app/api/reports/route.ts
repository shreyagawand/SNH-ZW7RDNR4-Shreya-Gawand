import { createHash } from "node:crypto";
import { z } from "zod";
import { body, need, route } from "@/lib/api";
import { env } from "@/lib/env";
import { resolvePeriod } from "@/lib/time";
import { collectAndBuild, storeReport } from "@/host/tools";
import { HttpError } from "@/engine/types";

const Body = z.object({
  kind: z.enum(["failure_analysis", "period_report", "product_comparison"]),
  period: z.string().max(40),
  productIds: z.array(z.string().uuid()).max(10).optional(),
  idempotencyKey: z.string().uuid(),
}).strict();

// Manual report builder: same data collection + storage code the intent path uses.
export const POST = (req: Request) => route(async (u) => {
  need(u, "reports:create");
  const b = await body(req, Body);
  if (b.kind === "product_comparison" && (b.productIds?.length ?? 0) < 2) throw new HttpError(400, "VALIDATION_FAILED", "Pick at least two products to compare.");
  let p; try { p = resolvePeriod(b.period, new Date(), env.tz); } catch (e) { throw new HttpError(400, "VALIDATION_FAILED", (e as Error).message); }
  const spec = { kind: b.kind, period: { from: p.from.toISOString(), to: p.to.toISOString(), label: p.label }, productIds: b.productIds };
  const content = await collectAndBuild(u.db, spec, env.tz);
  const key = createHash("sha256").update(`manual:${u.id}:${b.idempotencyKey}`).digest("hex");
  return storeReport(u.db, u.id, spec, content, key);
}, 201);
