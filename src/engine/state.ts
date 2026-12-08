import type { StepRow, StepStatus, WorkflowStatus } from "./types";

const W: Record<WorkflowStatus, WorkflowStatus[]> = {
  DRAFT: ["AWAITING_CLARIFICATION", "PLANNED", "BLOCKED", "FAILED"],
  AWAITING_CLARIFICATION: ["PLANNED", "BLOCKED", "FAILED", "AWAITING_CLARIFICATION", "CANCELLED"],
  PLANNED: ["RUNNING", "CANCELLED"],
  RUNNING: ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "AWAITING_APPROVAL"],
  AWAITING_APPROVAL: ["RUNNING", "REJECTED", "CANCELLED"],
  PARTIALLY_COMPLETED: ["RUNNING"],
  FAILED: ["RUNNING"],
  COMPLETED: [], BLOCKED: [], REJECTED: [], CANCELLED: [],
};
const S: Record<StepStatus, StepStatus[]> = {
  PENDING: ["RUNNING", "AWAITING_APPROVAL", "BLOCKED", "SKIPPED"],
  AWAITING_APPROVAL: ["PENDING", "RUNNING", "BLOCKED"],
  RUNNING: ["EXECUTED", "FAILED"],
  EXECUTED: ["VERIFIED", "UNCERTAIN", "FAILED"],
  FAILED: ["PENDING", "RUNNING"],
  SKIPPED: ["PENDING"],
  BLOCKED: [], VERIFIED: [], UNCERTAIN: ["PENDING"],
};
export const canWorkflow = (from: WorkflowStatus, to: WorkflowStatus) => W[from].includes(to);
export const canStep = (from: StepStatus, to: StepStatus) => S[from].includes(to);

/** Workflow status implied by its steps after a run (docs/system-design.md §4). */
export function statusFromSteps(steps: Pick<StepRow, "status">[]): WorkflowStatus {
  if (steps.every((s) => s.status === "VERIFIED")) return "COMPLETED";
  if (steps.some((s) => s.status === "AWAITING_APPROVAL")) return "AWAITING_APPROVAL";
  return steps.some((s) => s.status === "VERIFIED") ? "PARTIALLY_COMPLETED" : "FAILED";
}
