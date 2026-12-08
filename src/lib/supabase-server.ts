import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authCookie } from "./auth-cookie";
import { env } from "./env";

/** User-scoped client from the session cookie. Every query through it is subject to RLS. */
export async function userClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.anonKey, {
    cookieOptions: authCookie,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* read-only context (Server Component) */ } },
    },
  });
}

export type Me = { id: string; name: string; role: "viewer" | "analyst" | "admin"; permissions: string[] };

/** Verified identity + role + permissions, or null when not signed in. */
export async function currentUser(db?: SupabaseClient): Promise<(Me & { db: SupabaseClient }) | null> {
  const client = db ?? (await userClient());
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  const { data: p } = await client.from("profiles").select("name, role").eq("id", data.user.id).single();
  if (!p) return null;
  const { data: perms } = await client.from("role_permissions").select("permission").eq("role", p.role);
  return { id: data.user.id, name: p.name, role: p.role, permissions: (perms ?? []).map((r) => r.permission), db: client };
}
