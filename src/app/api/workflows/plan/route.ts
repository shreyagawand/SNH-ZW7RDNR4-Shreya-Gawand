import { body, route } from "@/lib/api";
import { PlanBody, planWorkflow } from "@/host/service";

export const POST = (req: Request) => route(async (u) => planWorkflow(u, await body(req, PlanBody)));
