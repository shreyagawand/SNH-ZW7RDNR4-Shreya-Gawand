import { createServerClient } from "@supabase/ssr";
import { authCookie } from "@/lib/auth-cookie";
import { env } from "@/lib/env";
import { NextResponse, type NextRequest } from "next/server";

// Refreshes the Supabase session cookie and gates pages. Real authorization happens in handlers/RLS, not here.
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(env.supabaseUrl, env.anonKey, {
    cookieOptions: authCookie,
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => { list.forEach(({ name, value }) => req.cookies.set(name, value)); res = NextResponse.next({ request: req }); list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)); },
    },
  });
  const { data } = await supabase.auth.getUser();
  const { pathname } = req.nextUrl;
  if (!data.user && !pathname.startsWith("/login") && !pathname.startsWith("/api")) return NextResponse.redirect(new URL("/login", req.url));
  if (data.user && pathname === "/login") return NextResponse.redirect(new URL("/", req.url));
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
