import type { Json } from "../lib/json.ts";
import { env } from "../lib/env";

export type Provider = { name: string; model: string; configured: () => boolean; call: (system: string, user: string, signal: AbortSignal) => Promise<string> };

async function post(url: string, init: { headers?: Record<string, string>; body: unknown }, signal: AbortSignal) {
  const r = await fetch(url, { method: "POST", signal, headers: { "content-type": "application/json", ...init.headers }, body: JSON.stringify(init.body) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<Json>;
}

export const openai: Provider = {
  name: "openai", model: env.openai.model, configured: () => !!env.openai.key,
  call: async (system, user, signal) => {
    const j = await post(`${env.openai.base}/chat/completions`, { headers: { authorization: `Bearer ${env.openai.key}` }, body: { model: env.openai.model, temperature: 0, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] } }, signal);
    return j.choices[0].message.content;
  },
};
export const gemini: Provider = {
  name: "gemini", model: env.gemini.model, configured: () => !!env.gemini.key,
  call: async (system, user, signal) => {
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${env.gemini.model}:generateContent`, { headers: { "x-goog-api-key": env.gemini.key! }, body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { temperature: 0, responseMimeType: "application/json" } } }, signal);
    return j.candidates[0].content.parts[0].text;
  },
};
export const ollama: Provider = {
  name: "ollama", model: env.ollama.model, configured: () => !!env.ollama.url,
  call: async (system, user, signal) => {
    const j = await post(`${env.ollama.url}/api/chat`, { body: { model: env.ollama.model, stream: false, format: "json", options: { temperature: 0 }, messages: [{ role: "system", content: system }, { role: "user", content: user }] } }, signal);
    return j.message.content;
  },
};
export const PROVIDERS: Record<string, Provider> = { openai, gemini, ollama };
