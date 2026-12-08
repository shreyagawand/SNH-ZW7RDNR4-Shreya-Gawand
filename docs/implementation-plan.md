# AccessFlow: Implementation Plan

Build vertically; a runnable app at every phase. The status column is updated as work completes (never marked done without evidence).

## 1. Phases

| # | Phase | Deliverable | Exit evidence |
|---|---|---|---|
| 0 | Docs | `docs/*.md` complete and consistent | this set |
| 1 | Foundation | Next.js app, Supabase local stack, migrations (schema, RLS, RPC, audit chain), seed script, login | `npm run db:reset && npm run seed` works; RLS test passes (viewer cannot read gateway events) |
| 2 | Engine | `engine/` (types, planner, policy, state, audit, executor) | unit tests: minimal plans, policy decisions, state transitions |
| 3 | Host | `host/` goal, resolve, queries, tools, instantiate, report; `llm/` providers + offline parser | unit tests; integration test runs `failure_analysis` end to end against local Supabase |
| 4 | API | route handlers per `api-spec.md` | integration tests: ownership, approval maker–checker, idempotency, retry |
| 5 | UI | shell + intent bar + workflow panel; payments, payment detail, products, reports (+ builder), workflows, approvals, settings | manual run in browser; Playwright e2e |
| 6 | Proof | eval harness, Playwright manual-baseline validation | eval table; baseline test |
| 7 | Hardening | accessibility pass, error/empty/loading states, README/docs sync, deployment notes | checklist in README §12.2 |

## 2. Scripts

`dev`, `build`, `start`, `typecheck`, `lint` / `lint:fix` (ESLint, Next.js and TypeScript presets), `test` (`node --test`), `db:start`, `db:reset` (apply migrations), `seed`, `eval`, `e2e` (Playwright; builds into `.next-e2e` so it never disturbs a running `next dev`). Docker: see [demo-and-deployment.md](demo-and-deployment.md).

## 3. Environment variables (`.env.local`, see `.env.example`)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `APP_TIMEZONE`, `LLM_PROVIDERS`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OLLAMA_URL`, `OLLAMA_MODEL`, and optionally `SUPABASE_INTERNAL_URL` (see [demo-and-deployment.md](demo-and-deployment.md)).

## 4. Conventions

TypeScript strict; ESLint clean (`npm run lint`), with `any` allowed only through the documented `Json` alias in `src/lib/json.ts` for validated JSON payloads; no em dashes in code, docs or UI copy; Zod at every boundary; no business logic in route handlers or components; engine never imports host; Tailwind only (no component library); no dependency added without a reason recorded here. Dependencies: `next react react-dom @supabase/supabase-js @supabase/ssr zod tailwindcss`; dev: `typescript @types/* @playwright/test`. LLM providers use `fetch` (no SDK).

## 5. Test plan (maps to README §15 and spec FR ids)

Unit (`node --test`): goal schema & period resolution (FR-02), planner minimality and baseline (FR-11), policy decisions and approval binding (FR-04), state transitions (FR-06), offline parser, provider failover with mocked `fetch` (FR-02), report export formats, audit metadata sanitizer.
Integration (local Supabase): RLS (viewer/analyst/admin), executor happy path with verification (FR-05/06), denial → `BLOCKED` (FR-04), approval flow incl. same-user refusal and scope change (FR-04), fault `once` → retry → verified and `persistent` → `PARTIALLY_COMPLETED` (FR-07), duplicate execute → 409, idempotent plan, audit chain verifies and detects tampering (FR-08), ownership (another user cannot read the workflow), prompt-injection text inside a data field does not alter the plan, spoofed UI-context ref rejected.
E2E (Playwright): login, run the primary prompt, see the plan and live steps, land on the report, history shows the trail; viewer blocked; approval across two users; payment investigation with clarification.

## 6. Status

Phases 0–6 built and verified locally (2026-12-06):
- `npm run typecheck`, `npm run lint` and `npm run build` clean.
- Docker image builds, is healthy, and serves login plus the primary workflow against local Supabase.
- `npm test`: 30 tests (unit + integration against local Supabase) pass.
- `npm run e2e`: 10 Playwright tests pass (primary journey, manual baseline, permissions, clarification, two-user approval with Realtime, fault once/persistent + retry, compare + export, keyboard).
- `npm run eval -- offline`: 44/44 on the golden set (written alongside the parser, so optimistic). Real providers print "not configured" until keys are set; their accuracy is unmeasured.
Phase 7 partial: no deployment, no axe/mobile audit. See README §12.2 for item-level status.


## 7. Competitive review additions
See `docs/competitive-review.md`: plan graph, voice input, impact stat and permission matrix were added after reviewing peer repos; the remaining gaps are listed there.
