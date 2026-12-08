import { z } from "zod";
import { body, route, type IdCtx } from "@/lib/api";
import { clarifyWorkflow } from "@/host/service";

export const POST = (req: Request, { params }: IdCtx) => route(async (u) =>
  clarifyWorkflow(u, (await params).id, (await body(req, z.object({ answer: z.array(z.string().max(80)).min(1).max(10) }).strict())).answer));
