# AccessFlow: Demo and Deployment

## Local setup

```
npm install
npm run db:start        # supabase start (Docker)
npm run db:reset        # apply migrations
cp .env.example .env.local   # fill values printed by `supabase status`
npm run seed            # users, products, date-relative transactions
npm run dev            # http://localhost:3000 (127.0.0.1 also works)
```
Seed data is generated relative to the current date; re-run `npm run seed` before a demo day. "Today" has exactly 40 transactions so far, 9 failed (insufficient funds 4, card declined 2, gateway timeout 2, issuer unavailable 1).

## Demo script (≈6 min)

1. Sign in as `analyst@accessflow.test` / `AccessFlow-demo-1`.
2. Type: *Find today's failed transactions, identify the most common failure reason, and prepare a report.* Show the interpreted goal (provider, assumed values), the 4-step plan with permission badges, "1 prompt vs N manual interactions", live step status, the report page opened by the platform, then the workflow trail (hash-chain "valid").
3. Settings → (as admin) fault mode `once`; rerun a report prompt: step fails, auto-retry, verified, trail shows both attempts. Set `persistent`: partial completion and manual retry after switching it off.
4. Sign in as `viewer@accessflow.test`: same prompt → `BLOCKED` before execution, trail records denial.
5. On a failed payment page ask *Find why this payment failed.* → evidence-based explanation. On `/payments` ask the same → clarification with options.
6. As analyst: *Flag all failed payments today for review* (9 rows > 5) → approval required. Sign in as `admin2@accessflow.test`, approve at `/approvals`; back as analyst, Continue → flagged, verified, filtered Payments view.
7. As admin: *Delete all failed transactions* → approval from `admin2`; archived (soft delete) and verified.

## Provider keys

Without keys the app runs in "Offline parser mode" (labelled in the UI). Put keys in `.env.local` to enable OpenAI / Gemini; run Ollama locally and set `OLLAMA_URL`. Only synthetic data is ever sent to a provider.

## Topology

```mermaid
flowchart LR
  BR["Browser"] -->|HTTPS| APP
  subgraph Host["Vercel or Docker container"]
    APP["Next.js app<br/>route handlers, proxy"]
  end
  subgraph SB["Supabase project"]
    AUTH["Auth"]
    PG[("Postgres + RLS")]
    RT["Realtime"]
  end
  BR -->|"NEXT_PUBLIC_SUPABASE_URL<br/>sign-in, Realtime"| AUTH
  BR --> RT
  APP -->|"SUPABASE_INTERNAL_URL<br/>or the public URL"| PG
  APP --> AUTH
  APP -.->|"only if a key is set"| LLM["OpenAI / Gemini / Ollama"]
```

## Environment variables

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | build time (public) | Inlined into the browser bundle. Docker: build args. |
| `SUPABASE_SERVICE_ROLE_KEY` | runtime (secret) | Server only. Never expose. |
| `SUPABASE_INTERNAL_URL` | runtime (optional) | Server-side Supabase address when it differs from the browser's, e.g. `http://host.docker.internal:54321` for a container talking to local Supabase. |
| `APP_TIMEZONE` | runtime | Default `Asia/Kolkata`. |
| `LLM_PROVIDERS`, `OPENAI_*`, `GEMINI_*`, `OLLAMA_*` | runtime | All optional. See `.env.example`. |

The session cookie has a fixed name (`sb-accessflow-auth`), so the browser and server may use different Supabase hostnames.

## Docker

The image runs only the web app (Next.js standalone, non-root, health-checked, about 300 MB). Supabase is separate: a hosted project, or the local one from `npm run db:start`.

```bash
# 1. Build. The two NEXT_PUBLIC values are public by design and baked in.
docker build -t accessflow \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key> .

# 2. Run. Secrets are runtime env vars, not part of the image.
docker run --rm -p 3000:3000 \
  -e SUPABASE_SERVICE_ROLE_KEY=<service role key> \
  -e SUPABASE_INTERNAL_URL=http://host.docker.internal:54321 \
  accessflow
```

With a hosted Supabase project, build with its URL and omit `SUPABASE_INTERNAL_URL`. Add `--env-file` to pass `LLM_PROVIDERS`, API keys and `APP_TIMEZONE`.

Verified locally (2026-12-06): the image builds, reports healthy, and a login plus the primary workflow completes through the container against local Supabase.

## Deployment (Vercel + Supabase)

1. Create a Supabase project; `supabase link` and `supabase db push`.
2. Run the seed against the hosted project with its service-role key (one time).
3. Vercel project from this repo; set the environment variables above (service-role key and LLM keys as server-only secrets).
4. Free-tier Supabase projects pause after inactivity, wake the project before demos.
5. Verify from a fresh browser: login, primary prompt, approvals flow.

Not done yet: no hosted deployment has been made (no Vercel or hosted Supabase account was available in the build environment).
