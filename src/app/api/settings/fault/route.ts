import { z } from "zod";
import { body, need, route } from "@/lib/api";
import { audit } from "@/engine/audit";
import { faultMode } from "@/engine/executor";
import { adminClient } from "@/lib/supabase";

export const GET = () => route(async () => ({ mode: await faultMode(adminClient()) }));
// Demo tooling: makes report persistence fail so recovery can be shown. Admin only, always bannered in the UI.
export const POST = (req: Request) => route(async (u) => {
  need(u, "settings:fault");
  const { mode } = await body(req, z.object({ mode: z.enum(["off", "once", "persistent"]) }).strict());
  await adminClient().from("app_settings").update({ value: mode }).eq("key", "fault_mode");
  await audit(adminClient(), { actorId: u.id, type: "fault.toggled", message: `Fault injection set to "${mode}".`, metadata: { mode } });
  return { mode };
});
