import type { ZodType } from "zod";
import { ZodError } from "zod";
import { HttpError } from "../engine/types";
import { currentUser } from "./supabase-server";

export type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** Auth + error envelope shared by every route handler. Handlers hold no business logic. */
export async function route(fn: (u: User) => Promise<unknown>, status = 200): Promise<Response> {
  try {
    const u = await currentUser();
    if (!u) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in.");
    return Response.json(await fn(u), { status });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    if (e instanceof ZodError) return Response.json({ error: { code: "VALIDATION_FAILED", message: e.issues[0]?.message ?? "Invalid request." } }, { status: 400 });
    console.error(e);
    return Response.json({ error: { code: "INTERNAL", message: "Something went wrong. Please try again." } }, { status: 500 });
  }
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const json = await req.json().catch(() => { throw new HttpError(400, "VALIDATION_FAILED", "Request body must be JSON."); });
  return schema.parse(json);
}
export const need = (u: User, perm: string) => { if (!u.permissions.includes(perm)) throw new HttpError(403, "PERMISSION_DENIED", `Requires permission "${perm}".`); };
type Ctx<P> = { params: Promise<P> };
export type IdCtx = Ctx<{ id: string }>;
export type StepCtx = Ctx<{ id: string; stepId: string }>;
