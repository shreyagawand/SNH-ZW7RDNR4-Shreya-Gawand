import { createBrowserClient } from "@supabase/ssr";
import { authCookie } from "./auth-cookie";
let c: ReturnType<typeof createBrowserClient> | undefined;
export const browserClient = () =>
  (c ??= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { cookieOptions: authCookie }));
