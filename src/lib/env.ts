// Central env access. Server-only values must never be imported by client components.
export const env = {
  tz: process.env.APP_TIMEZONE ?? "Asia/Kolkata",
  // Server-side address of Supabase. Differs from the browser one only when the app runs in a container (see docs/demo-and-deployment.md).
  supabaseUrl: process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  providers: (process.env.LLM_PROVIDERS ?? "openai,gemini,ollama,offline").split(",").map((s) => s.trim()).filter(Boolean),
  openai: { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? "gpt-4o-mini", base: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1" },
  gemini: { key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL ?? "gemini-2.0-flash" },
  ollama: { url: process.env.OLLAMA_URL, model: process.env.OLLAMA_MODEL ?? "llama3.1" },
};
