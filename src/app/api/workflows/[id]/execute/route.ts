import { route, type IdCtx } from "@/lib/api";
import { executeWorkflow } from "@/host/service";

export const maxDuration = 120;
export const POST = (_: Request, { params }: IdCtx) => route(async (u) => executeWorkflow(u, (await params).id));
