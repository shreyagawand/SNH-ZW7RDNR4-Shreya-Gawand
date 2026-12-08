import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

/** Service-role client. Server only: workflow/audit bookkeeping, seeding, settings. */
let admin: SupabaseClient | undefined;
export function adminClient(): SupabaseClient {
  return (admin ??= createClient(env.supabaseUrl, env.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }));
}
