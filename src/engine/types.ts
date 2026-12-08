import type { Json } from "../lib/json.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ZodType } from "zod";

export type Fact = string;
export type Action = { id: string; tool: string; label: string; input: unknown; pre: Fact[]; eff: Fact[]; cost: number };

export const WORKFLOW_STATUSES = ["DRAFT", "AWAITING_CLARIFICATION", "PLANNED", "AWAITING_APPROVAL", "RUNNING", "PARTIALLY_COMPLETED", "COMPLETED", "FAILED", "BLOCKED", "REJECTED", "CANCELLED"] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];
export const STEP_STATUSES = ["PENDING", "BLOCKED", "AWAITING_APPROVAL", "RUNNING", "EXECUTED", "VERIFIED", "UNCERTAIN", "FAILED", "SKIPPED"] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export type ErrorCode = "PERMISSION_DENIED" | "VALIDATION_FAILED" | "TIMEOUT" | "STORAGE_UNAVAILABLE" | "SCOPE_CHANGED" | "NOT_FOUND" | "VERIFICATION_FAILED" | "NO_MATCHING_DATA" | "UNSUPPORTED_INTENT" | "INTERNAL";
const RETRYABLE: ErrorCode[] = ["TIMEOUT", "STORAGE_UNAVAILABLE"];
export class ToolError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message); }
  get retryable() { return RETRYABLE.includes(this.code); }
}

export type Decision = "allow" | "deny" | "approval";
export type Policy = { decision: Decision; reason: string; scope?: { count: number } };
export type FaultMode = "off" | "once" | "persistent";

export type ToolCtx = {
  db: SupabaseClient; // user-scoped: RLS applies
  userId: string;
  workflowId: string;
  attempt: number; // 1-based, counts across manual retries
  fault: FaultMode;
  tz: string;
  depOutputs: Record<string, Json>; // outputs of dependency steps, keyed by tool name
};

export type Tool<I = Json, O = Json> = {
  name: string;
  description: string;
  schema: ZodType<I>;
  permission: string | ((input: I) => string);
  risk: "read" | "write" | "destructive";
  retry: "safe" | "idempotency_required" | "never";
  needsApproval?: (scope: { count: number }) => boolean;
  estimate?: (input: I, ctx: ToolCtx) => Promise<{ count: number }>;
  run: (input: I, ctx: ToolCtx) => Promise<O>;
  verify: (out: O, input: I, ctx: ToolCtx) => Promise<"verified" | "failed" | "uncertain">;
  summarize?: (out: O) => string;
};
export type Registry = Record<string, Tool>;

export type StepRow = {
  id: string; workflow_id: string; idx: number; tool: string; description: string; input: Json; output: Json;
  deps: number[]; required_permission: string | null; status: StepStatus; policy: Policy;
  attempt_count: number; error_code: string | null; error_message: string | null;
};
export type WorkflowRow = {
  id: string; user_id: string; prompt: string; ui_context: Json; goal: Json; status: WorkflowStatus; provider: string | null;
  clarification: Json; clarification_rounds: number; plan_meta: Json; error_code: string | null; error_message: string | null;
  idempotency_key: string; created_at: string; started_at: string | null; completed_at: string | null;
};

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
