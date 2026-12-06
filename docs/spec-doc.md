# AccessFlow — Functional & Non-Functional Specification

Source of truth for *what* the product does. `README.md` holds the brief and rationale; this file holds testable requirements. Where they differ, this file and the other `docs/*.md` files win for implementation.

## 1. Product

AccessFlow is an intent-native payments & sales operations console. The user states a goal in natural language from any screen. The platform extracts a **goal** (target application state), finds the shortest valid **plan** through the application's action graph, checks permissions per step, executes real operations, verifies the outcome, moves the real UI to the result, and records an auditable trail.

## 2. Roles and permissions

One role per user. Permissions are rows in `role_permissions`; they are enforced by the policy engine **and** by database RLS.

| Permission | viewer | analyst | admin |
|---|:-:|:-:|:-:|
| `transactions:read` | ✓ | ✓ | ✓ |
| `products:read` | ✓ | ✓ | ✓ |
| `reports:read` | ✓ | ✓ | ✓ |
| `transactions:read_gateway` (event timeline, gateway messages) | | ✓ | ✓ |
| `reports:create` | | ✓ | ✓ |
| `reports:export` | | ✓ | ✓ |
| `transactions:flag` | | ✓ | ✓ |
| `transactions:delete` (soft-delete / archive) | | | ✓ |
| `approvals:decide` | | | ✓ |
| `audit:read_all` (all workflows, all audit events) | | | ✓ |
| `settings:fault` (fault-injection switch) | | | ✓ |

Demo users (password `AccessFlow-demo-1`): `viewer@accessflow.test`, `analyst@accessflow.test`, `admin@accessflow.test`, `admin2@accessflow.test`. The second admin exists because approvals need a different user than the requester.

## 3. Supported goals

The LLM maps a request to exactly one goal `kind` (see `ai-orchestration.md`). Anything else becomes `unsupported` and is refused with a reason, never guessed.

| Goal kind | Example request | Result |
|---|---|---|
| `failure_analysis` | "Find today's failed transactions, identify the most common failure reason, and prepare a report." | Persisted report; UI opens it |
| `period_report` | "Prepare a monthly performance report using last month's data." | Persisted report; UI opens it |
| `compare_products` | "Compare Aurora Headphones, Nimbus Speaker and Pulse Watch on last month's sales." | Persisted comparison report; UI opens it |
| `investigate_payment` | "Find why this payment failed." (on a payment page) | Payment page opens with evidence-based explanation |
| `show_payments` | "Show failed payments from yesterday for Pulse Watch." | Payments screen opens with filters applied |
| `flag_payments` | "Flag all failed payments today for review." | Rows flagged (approval above 5 rows); Payments screen opens with `flagged` filter |
| `delete_payments` | "Delete all failed transactions." | Always approval-gated, admin only; soft-delete (archive), reversible |
| `export_report` | "Export my latest report as CSV." | Download link |
| `unsupported` | "Book me a flight." | Refusal with reason |

A request may add an export (`export` format) to `failure_analysis`, `period_report` and `compare_products`.

## 4. Functional requirements

IDs match README §4. Each has acceptance criteria that are covered by a test (see `implementation-plan.md` §5).

- **FR-01 Intent input.** Composer in the app shell on every page; empty/over-long (>500 chars) input rejected; example prompts shown; original text stored.
- **FR-02 Intent interpretation.** LLM output is parsed with a Zod schema; invalid output triggers one repair retry, then provider failover, then the deterministic parser. Unsupported and ambiguous requests are handled explicitly. Model output is never executed directly.
- **FR-03 Workflow generation.** Steps reference allowlisted tools with schema-validated input, dependency indexes, required permission, status, policy decision. The plan is inspectable before execution and contains no code.
- **FR-04 Permission validation.** Evaluated at plan time and re-evaluated immediately before each step. Decisions: `allow`, `deny`, `approval`. If any step is denied at plan time the workflow is `BLOCKED` and nothing runs. Approvals are by a different user holding `approvals:decide`, bound to the exact input and scope count, and void if the scope changes.
- **FR-05 Execution.** Handlers perform real database operations through a user-scoped Supabase client (RLS applies). Each attempt records start, result, status.
- **FR-06 Verification.** Each tool defines `verify`. `VERIFIED` is the only success state. A workflow is `COMPLETED` only when every step is `VERIFIED`.
- **FR-07 Failure handling.** Errors are classified (`PERMISSION_DENIED`, `VALIDATION_FAILED`, `TIMEOUT`, `STORAGE_UNAVAILABLE`, `SCOPE_CHANGED`, `NOT_FOUND`, `VERIFICATION_FAILED`, `INTERNAL`). One automatic retry for retryable errors on tools whose retry policy allows it; manual retry endpoint for failed steps; completed steps are never re-run; partial completion is shown honestly.
- **FR-08 Audit.** Append-only, hash-chained per workflow; viewable per workflow; owners see their own, `audit:read_all` sees all.
- **FR-09 Accessibility.** Keyboard operable, labelled controls, `aria-live` status announcements, visible focus, non-colour status cues, AA contrast, reduced-motion respected.
- **FR-10 Adaptive task presentation.** The destination screen for each goal foregrounds the relevant content (payment evidence, breakdown, comparison) and shows a "Created by workflow" banner linking to the trail.
- **FR-11 Shortest valid workflow.** Deterministic minimum-cost search over the action graph; manual baseline computed by the same search over UI affordances. Shown in the plan as *steps* vs *manual interactions*.
- **FR-12 Real application state.** Every goal ends with `open_view` to an allowlisted route with validated query parameters; the screen is reproducible from its URL. UI context from the client is an untrusted hint and is re-validated.
- **FR-13 Clarification.** Missing/ambiguous parameters produce `AWAITING_CLARIFICATION` with a specific question and options from data the user may read. Maximum two rounds.

## 5. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | No model-generated SQL/code; Zod on every boundary; service-role key server-only; RLS on every table; audit insert-only; secrets never in logs/prompts/client bundle |
| Privacy | Only synthetic data is sent to LLMs; prompts contain no emails or tokens |
| Performance | Plan generation excluding LLM latency < 200 ms; each tool call < 15 s timeout; list queries paginated (25/page) and indexed; aggregates computed in SQL |
| Reliability | State persisted after every step; idempotency keys for workflow creation and report generation; double `execute` is rejected with 409 |
| Accessibility | WCAG 2.2 AA targets for primary flows |
| Observability | Every LLM call records provider, model, latency, validation result in the audit trail |
| Time | All "today / last month" resolution uses `APP_TIMEZONE` (default `Asia/Kolkata`) |

## 6. Out of scope

Arbitrary website automation, model-generated code or SQL, multi-agent systems, real payment gateways, real customer data.
