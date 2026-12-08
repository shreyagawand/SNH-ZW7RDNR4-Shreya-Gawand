# AccessFlow: System Design

Modular monolith: one Next.js app (App Router, Node runtime) + Supabase (Postgres, Auth, Realtime). No other services.

## 1. Layers and code layout

```mermaid
flowchart LR
  B["Browser<br/>shell, intent bar, workflow panel"] -->|"REST + session cookie"| API["Next.js route handlers<br/>src/app/api"]
  B -. "Realtime (RLS applies)" .-> DB
  API --> SVC["host/service.ts<br/>plan, execute, clarify, cancel"]
  SVC --> LLM["llm/<br/>goal extraction only"]
  SVC --> HOST["host/<br/>resolve, instantiate, tools"]
  SVC --> ENG["engine/<br/>planner, policy, executor, audit"]
  HOST --> ENG
  ENG --> DB[("Supabase Postgres<br/>RLS, audit hash chain")]
  HOST --> DB
  LLM --> PRV["OpenAI / Gemini / Ollama<br/>or offline parser"]
```

The `engine/` layer is application-agnostic; everything specific to payments and sales lives in `host/`.

```
src/
  app/                    Next.js routes
    (app)/                authenticated screens (payments, products, reports, workflows, approvals, settings)
    login/
    api/                  route handlers (thin: auth → validate → call service)
  engine/                 app-agnostic intent engine (knows nothing about payments)
    types.ts              Action, Plan, Goal envelope, Tool, errors
    planner.ts            fact-state shortest-path search (+ human baseline)
    policy.ts             allow / deny / approval decisions
    executor.ts           run steps, retry, verify, persist, audit
    audit.ts              append-only audit writer, metadata sanitizer
    state.ts              explicit workflow/step status transitions
  host/                   the demo application registered with the engine
    goal.ts               Zod goal schema, date/period resolution
    tools.ts              tool registry (handlers, verify, policy metadata)
    instantiate.ts        goal → candidate actions + target facts (agent + human)
    queries.ts            data-access functions shared by tools AND screens
    resolve.ts            name/reference resolution, clarification options
    report.ts             report blocks, CSV/JSON/Markdown export
  llm/                    providers (openai, gemini, ollama), failover, fallback parser
  lib/                    supabase clients, env, time helpers
  components/             UI (shell, intent bar, workflow panel, tables, report view)
supabase/migrations/      schema, RLS, RPC, triggers
supabase/seed.ts → scripts/seed.ts
tests/                    node:test unit + integration + e2e
```

Rules: `engine/` imports nothing from `host/`. Route handlers contain no business logic. Screens and tools call the same `queries.ts`, so manual and intent paths cannot diverge.

## 2. The action graph (core idea)

*Application state* is a set of **facts** (strings): `route:/reports/new`, `form:kind=failure_analysis`, `tx:<k>` (sample loaded), `groups:<k>`, `stats:<k>`, `sales:<k>`, `comparison:<k>`, `report:<kind>:<k>`, `view:report:<kind>:<k>`, `view:payments:<k>`, `view:payment:<ref>`, `export:<kind>:<k>:<fmt>`. `<k>` is a short canonical key derived from filters/period.

An **Action** is a concrete instance: `{id, tool, input, pre[], eff[], cost, humanClicks?, human?}`.

* `instantiate(goal, ctx)` (host) returns `{ targets[], initial[], agent[], human[] }`.
  * `agent` are the system actions (tools) the platform may run; each costs 1 (plus 0.01 for write, 0.02 for destructive, to prefer lower-risk ties).
  * `human` are UI affordances a person would click (`nav`, `set filter`, `submit form`, `export button`), each with a click cost.
* `plan(initial, targets, actions)` (engine) runs Dijkstra over states = sets of facts. An action is applicable when `pre ⊆ state`; applying it adds `eff`. Goal reached when `targets ⊆ state`. Returns the ordered action list with cost, or `null`.
* **Agent plan** = `plan(initial, targets, agent)`. **Manual baseline** = `plan(initial, targets, human)` cost in clicks. Steps shown vs manual interactions; the user's own cost is 1 prompt (+ approvals/clarifications).
* Step dependencies are derived: step *j* depends on step *i* if *i* produced a fact in *j*'s `pre`.
* The search space is small (≈10–20 actions); a state-count cap (50 000) guards pathological inputs.

Why: shortest plan by construction, reproducible and testable without a model, and the LLM cannot add tool calls (see `ai-orchestration.md`).

## 3. Request flow

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant UI as Browser
  participant API as /api/workflows
  participant L as LLM layer
  participant H as host (resolve, instantiate)
  participant E as engine (planner, policy, executor)
  participant DB as Supabase
  U->>UI: types a goal
  UI->>API: POST /plan {prompt, uiContext, idempotencyKey}
  API->>DB: insert workflow (DRAFT) and audit
  API->>L: interpret(prompt)
  L-->>API: validated Goal (provider chain)
  API->>H: resolve(goal)
  alt a choice is needed
    H-->>API: clarification
    API-->>UI: AWAITING_CLARIFICATION
  else unsupported
    H-->>API: unsupported
    API-->>UI: FAILED (UNSUPPORTED_INTENT)
  else resolved
    H->>E: instantiate, then plan (agent and manual)
    E->>E: policy.evaluate each step
    E->>DB: insert steps, plan_meta, audit events
    API-->>UI: PLANNED, AWAITING_APPROVAL or BLOCKED
  end
  UI->>API: POST /execute (requester's own session)
  loop each step in order
    API->>E: permission re-check, run tool, verify
    E->>DB: user-scoped read or write, step status
    DB-->>UI: Realtime row change
  end
  API-->>UI: COMPLETED with open_view href
  UI->>UI: router.push(href)
```

Server steps in order: authenticate (Supabase JWT), validate the payload (Zod) and look up the idempotency key, insert the workflow with the service role, interpret, resolve, plan, evaluate policy per step, persist. Each stage writes an audit event (`workflow.created`, `intent.interpreted`, `plan.created`, `policy.decision` per step).

(*) Approval is requested lazily: the plan marks the step `needs_approval`; the approval row is created when execution reaches it (or immediately on `execute`). The UI shows "needs approval" in the plan.

## 4. State machines (explicit transitions, enforced in `engine/state.ts`)

```mermaid
stateDiagram-v2
  direction LR
  [*] --> DRAFT
  DRAFT --> AWAITING_CLARIFICATION
  DRAFT --> PLANNED
  DRAFT --> BLOCKED
  DRAFT --> FAILED
  AWAITING_CLARIFICATION --> PLANNED
  AWAITING_CLARIFICATION --> BLOCKED
  AWAITING_CLARIFICATION --> FAILED
  PLANNED --> RUNNING
  PLANNED --> CANCELLED
  RUNNING --> COMPLETED
  RUNNING --> PARTIALLY_COMPLETED
  RUNNING --> FAILED
  RUNNING --> AWAITING_APPROVAL
  AWAITING_APPROVAL --> RUNNING
  AWAITING_APPROVAL --> REJECTED
  AWAITING_APPROVAL --> CANCELLED
  PARTIALLY_COMPLETED --> RUNNING: manual retry (retry-safe steps only)
  FAILED --> RUNNING: manual retry (retry-safe steps only)
  COMPLETED --> [*]
  BLOCKED --> [*]
  REJECTED --> [*]
  CANCELLED --> [*]
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> PENDING
  PENDING --> RUNNING
  PENDING --> AWAITING_APPROVAL
  PENDING --> BLOCKED
  PENDING --> SKIPPED
  AWAITING_APPROVAL --> PENDING: approved
  AWAITING_APPROVAL --> BLOCKED: rejected
  RUNNING --> EXECUTED
  RUNNING --> FAILED
  EXECUTED --> VERIFIED
  EXECUTED --> UNCERTAIN
  EXECUTED --> FAILED
  FAILED --> RUNNING: retry
  VERIFIED --> [*]
```

`VERIFIED` is the only success state. `BLOCKED` never goes to `RUNNING` without a new policy decision.

Workflow status after a run: all steps `VERIFIED` → `COMPLETED`; any `AWAITING_APPROVAL` → `AWAITING_APPROVAL`; otherwise some `VERIFIED` + any non-verified → `PARTIALLY_COMPLETED`; none verified → `FAILED`.

## 5. Executor algorithm

```mermaid
flowchart TD
  A["Claim: atomic UPDATE to RUNNING<br/>(only if status allows and caller owns it)"] -->|"0 rows"| X["409 conflict"]
  A --> B{"Next step?"}
  B -->|"none left"| Z["Finalize workflow status"]
  B --> C{"Already VERIFIED?"}
  C -->|yes| B
  C -->|no| D{"All dependencies VERIFIED?"}
  D -->|no| S["SKIPPED"] --> B
  D -->|yes| E["Fresh permission load + policy.evaluate<br/>(re-estimates scope)"]
  E -->|deny| K["BLOCKED"] --> B
  E -->|approval| F{"Approved approval with<br/>same input hash and scope?"}
  F -->|no| G["Create pending approval<br/>step AWAITING_APPROVAL, stop"] --> Z
  F -->|yes| H
  E -->|allow| H["Run tool with the user-scoped client<br/>15 s timeout"]
  H -->|error| I{"Retryable and attempts left?"}
  I -->|yes| H
  I -->|no| J["FAILED with error code"] --> B
  H --> V["Verify by read-back or recount"]
  V -->|verified| OK["VERIFIED"] --> B
  V -->|mismatch| J2["FAILED: VERIFICATION_FAILED"] --> B
  V -->|"verify threw"| U["UNCERTAIN"] --> B
```

Reference pseudo-code:

```
claim: UPDATE workflows SET status='RUNNING' WHERE id=? AND status IN (PLANNED, AWAITING_APPROVAL, PARTIALLY_COMPLETED, FAILED) AND user_id = me   → 0 rows ⇒ 409
for step in steps ordered by idx:
  skip if VERIFIED
  if any dep not VERIFIED → SKIPPED (audit step.skipped); continue
  perms = loadPermissions(me)                      # fresh read
  decision = policy.evaluate(step, perms, estimate())   # re-validates scope
  deny      → BLOCKED, audit, continue (later deps get SKIPPED)
  approval  → find approved approval whose input_hash and scope match; none ⇒ create pending approval, step AWAITING_APPROVAL, stop loop
  attempt loop (max 2 when retry allowed and error retryable; 300 ms backoff):
     RUNNING, attempt_count++, audit step.started
     out = await withTimeout(tool.handler(input, ctx), 15 s)      # ctx.db = user-scoped client
     step.output = out; EXECUTED
     v = await tool.verify(out, ctx)    # read-back or recount
     verified → VERIFIED | failed → FAILED(VERIFICATION_FAILED) | threw → UNCERTAIN
  error → classify → FAILED (audit step.failed with code); retry if allowed
finalize workflow status (see §4)
```
Handlers receive `depOutputs` (outputs of dependency steps keyed by tool name). Idempotency: `generate_report` uses key `sha256(workflowId:stepIdx)` with a unique index; a repeat returns the existing report.

## 6. Policy engine

`evaluate({tool, input, permissions, estimate}) → {decision, reason, scope?}`
1. permission missing → `deny` ("requires `x`").
2. tool approval rule: `flag_transactions` with `scope.count > 5` → `approval`; `delete_transactions` → always `approval`.
3. else `allow`.
Approval row stores `input_hash = sha256(canonical(input))` and `scope = {count}`. At execution the policy re-runs `estimate`; a different count or input hash invalidates the approval (`SCOPE_CHANGED`, new approval required). Approver must differ from requester and hold `approvals:decide` (checked in API **and** by RLS update policy).

## 7. Defense in depth for data access

1. Policy engine (application) decides per step.
2. Tool handlers query through the **user-scoped** Supabase client (user JWT) so RLS filters rows and rejects writes without the permission (`has_perm()`).
3. Service-role client is used only for: workflow/step/audit/approval bookkeeping, seeding, fault setting. Never reachable from the browser.
4. Audit table: no UPDATE/DELETE grants; hash chain trigger.

## 8. Realtime

`workflows`, `workflow_steps`, `approvals`, `audit_events` are in the `supabase_realtime` publication. The browser subscribes per workflow with the user's session (RLS applies) and refetches `GET /api/workflows/:id` on change. The execute POST response also triggers a final refetch.

## 9. UI context hint

`uiContext = {route, params}` from `usePathname()`. `/payments/<reference>` yields the "selected payment". The server validates the shape, resolves the reference through the user-scoped client (so an unreadable payment is simply "not found") and audits a `ui_context.rejected` event when the hint fails.

## 10. Failure injection (demo tooling)

`app_settings.fault_mode ∈ {off, once, persistent}`, changed by `settings:fault` holders; an always-visible banner shows when not `off`. In `generate_report`'s data-access path: `once` fails attempt 1 per workflow with `STORAGE_UNAVAILABLE` (retryable); `persistent` fails every attempt. Documented as demo tooling.

## 11. Runtime and deployment

Node.js runtime on Vercel (Fluid Compute) or the Docker image (Next.js standalone server); execute requests may run up to the platform default (300 s), a workflow normally finishes in seconds. Topology, environment variables and Docker usage are in [demo-and-deployment.md](demo-and-deployment.md).
