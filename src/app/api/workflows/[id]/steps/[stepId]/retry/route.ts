import { route, type StepCtx } from "@/lib/api";
import { executeWorkflow } from "@/host/service";

export const maxDuration = 120;
export const POST = (_: Request, { params }: StepCtx) => route(async (u) => { const p = await params; return executeWorkflow(u, p.id, { retryStepId: p.stepId }); });
