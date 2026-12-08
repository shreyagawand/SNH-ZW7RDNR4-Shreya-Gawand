# AccessFlow

Intent-based web navigation (SNH-WD-05, WebIntentOS). Say the goal in one sentence; the app builds the shortest valid plan over real application actions, checks permissions, runs and verifies each step, then opens the resulting screen. Every step lands in a tamper-evident audit trail.

Stack: Next.js 16, React 19, Tailwind 4, Supabase (Postgres, Auth, RLS, Realtime), Zod. LLM providers (OpenAI, Gemini, Ollama) are optional; a rule-based parser is the fallback.

## Quick start

```bash
cp .env.example .env.local        # fill from `supabase status -o env`
npm install
npm run db:start && npm run db:reset && npm run seed
npm run dev                       # http://localhost:3000, demo accounts on /login
```

Docker: `docker build -t accessflow --build-arg NEXT_PUBLIC_SUPABASE_URL=... --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... .` (details in [deployment docs](docs/demo-and-deployment.md#docker)).

Checks: `npm run lint` · `npm run typecheck` · `npm test` · `npm run e2e` · `npm run eval -- offline`

## Documentation

| Read | For |
|---|---|
| [docs/README.md](docs/README.md) | The product brief, scope and acceptance checklist |
| [docs/spec-doc.md](docs/spec-doc.md) | Requirements, roles and permissions |
| [docs/system-design.md](docs/system-design.md) | Architecture, planner, state machines, executor |
| [docs/database-design.md](docs/database-design.md) | Schema, RLS, RPCs, seed data |
| [docs/api-spec.md](docs/api-spec.md) | Endpoints and error codes |
| [docs/ai-orchestration.md](docs/ai-orchestration.md) | LLM layer, tools, evaluation harness |
| [docs/implementation-plan.md](docs/implementation-plan.md) | Phases, scripts, conventions, current status |
| [docs/demo-and-deployment.md](docs/demo-and-deployment.md) | Setup, demo script, Docker, hosting |
| [docs/competitive-review.md](docs/competitive-review.md) | Review of other SNH-WD-05 repos |

## Status and limitations

Verified locally: lint, typecheck, build, 30 unit and integration tests, 10 Playwright tests, Docker image. Not done: hosted deployment; live OpenAI, Gemini and Ollama calls are untested. See [implementation-plan.md](docs/implementation-plan.md#6-status).
