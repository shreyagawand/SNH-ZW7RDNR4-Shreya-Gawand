# AccessFlow — Demo and Deployment

## Local setup

```
npm install
npm run db:start        # supabase start (Docker)
npm run db:reset        # apply migrations
cp .env.example .env.local   # fill values printed by `supabase status`
npm run seed            # users, products, date-relative transactions
npm run dev
```
Seed data is generated relative to the current date; re-run `npm run seed` before a demo day. "Today" has exactly 40 transactions so far, 9 failed (insufficient funds 4, card declined 2, gateway timeout 2, issuer unavailable 1).

## Demo script (≈6 min)

1. Sign in as `analyst@accessflow.test` / `AccessFlow-demo-1`.
2. Type: *Find today's failed transactions, identify the most common failure reason, and prepare a report.* Show the interpreted goal (provider, assumed values), the 4-step plan with permission badges, "1 prompt vs N manual interactions", live step status, the report page opened by the platform, then the workflow trail (hash-chain "valid").
3. Settings → (as admin) fault mode `once`; rerun a report prompt: step fails, auto-retry, verified — trail shows both attempts. Set `persistent`: partial completion and manual retry after switching it off.
4. Sign in as `viewer@accessflow.test`: same prompt → `BLOCKED` before execution, trail records denial.
5. On a failed payment page ask *Find why this payment failed.* → evidence-based explanation. On `/payments` ask the same → clarification with options.
6. As analyst: *Flag all failed payments today for review* (9 rows > 5) → approval required. Sign in as `admin2@accessflow.test`, approve at `/approvals`; back as analyst, Continue → flagged, verified, filtered Payments view.
7. As admin: *Delete all failed transactions* → approval from `admin2`; archived (soft delete) and verified.

## Provider keys

Without keys the app runs in "Offline parser mode" (labelled in the UI). Put keys in `.env.local` to enable OpenAI / Gemini; run Ollama locally and set `OLLAMA_URL`. Only synthetic data is ever sent to a provider.

## Deployment (Vercel + Supabase)

1. Create a Supabase project; `supabase link` and `supabase db push`.
2. Run the seed against the hosted project with its service-role key (one time).
3. Vercel project from this repo; set the environment variables above (service-role key and LLM keys as server-only secrets).
4. Free-tier Supabase projects pause after inactivity — wake the project before demos.
5. Verify from a fresh browser: login, primary prompt, approvals flow.
