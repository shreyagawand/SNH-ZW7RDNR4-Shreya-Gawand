import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Policy, Tool } from "./types";

export async function loadPermissions(admin: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data: p } = await admin.from("profiles").select("role").eq("id", userId).single();
  if (!p) return new Set();
  const { data } = await admin.from("role_permissions").select("permission").eq("role", p.role);
  return new Set((data ?? []).map((r) => r.permission));
}

export const requiredPermission = (tool: Tool, input: unknown): string =>
  typeof tool.permission === "function" ? tool.permission(input) : tool.permission;

/** Server-side decision for one step. The model never participates. */
export function evaluate(tool: Tool, input: unknown, perms: Set<string>, scope?: { count: number }): Policy {
  const need = requiredPermission(tool, input);
  if (!perms.has(need)) return { decision: "deny", reason: `Requires permission "${need}", which your role does not have.`, scope };
  if (tool.needsApproval?.(scope ?? { count: 0 })) {
    return { decision: "approval", reason: `Affects ${scope?.count ?? 0} record(s); a second user with approval authority must approve.`, scope };
  }
  return { decision: "allow", reason: `Permission "${need}" granted.`, scope };
}

export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
export const inputHash = (input: unknown) => createHash("sha256").update(canonical(input)).digest("hex");
