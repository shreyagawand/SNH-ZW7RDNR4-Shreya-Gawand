import { redirect } from "next/navigation";
import { currentUser } from "./supabase-server";

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}
export type SP = Promise<Record<string, string | undefined>>;
export const qs = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v) p.set(k, v); return p.size ? `?${p}` : ""; };
