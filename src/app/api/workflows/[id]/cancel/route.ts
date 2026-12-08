import { route, type IdCtx } from "@/lib/api";
import { cancelWorkflow } from "@/host/service";

export const POST = (_: Request, { params }: IdCtx) => route(async (u) => cancelWorkflow(u, (await params).id));
