# AccessFlow: API Specification

All routes are Next.js route handlers under `/api`, Node runtime, JSON, authenticated by the Supabase session cookie. Every body is validated with Zod. Errors:

```json
{ "error": { "code": "PERMISSION_DENIED", "message": "…", "details": {} } }
```
Codes → HTTP: `UNAUTHENTICATED` 401, `PERMISSION_DENIED` 403, `NOT_FOUND` 404, `VALIDATION_FAILED` 400, `CONFLICT` 409, `UNSUPPORTED_INTENT` 422, `INTERNAL` 500 (no stack traces).

Workflow ownership: a user can read/mutate only their own workflows; holders of `audit:read_all` can read (not mutate) all.

## Workflows

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/api/workflows/plan` | `{prompt (1–500), uiContext?:{route, params?}, idempotencyKey (uuid)}` | `{workflow, steps}`; status `PLANNED`, `AWAITING_CLARIFICATION`, `BLOCKED`, or `FAILED` (unsupported). Repeating the same key returns the existing workflow (200). |
| POST | `/api/workflows/:id/execute` | - | Runs the workflow; returns `{workflow, steps}` at the end (or at the first approval gate). 409 if already running/finished. Only the owner. |
| GET | `/api/workflows/:id` | - | `{workflow, steps, approvals}` |
| GET | `/api/workflows` | `?page=` | `{workflows[], page, pageSize:25, total}` (own; all for `audit:read_all` with `?scope=all`) |
| GET | `/api/workflows/:id/events` | `?page=` | `{events[], chainValid}` |
| POST | `/api/workflows/:id/clarify` | `{answer: string[]}` | Re-plans; returns `{workflow, steps}`. Max 2 rounds. |
| POST | `/api/workflows/:id/approve` | `{reason?}` | Approver ≠ requester, `approvals:decide`. Records approval for the pending step. Does **not** execute; the requester continues with `/execute`. |
| POST | `/api/workflows/:id/reject` | `{reason?}` | Marks approval rejected; step `BLOCKED`; workflow `REJECTED`. |
| POST | `/api/workflows/:id/steps/:stepId/retry` | - | Retry a `FAILED` step whose tool retry policy ≠ `never`; re-runs only that step and then the remaining steps. |
| POST | `/api/workflows/:id/cancel` | - | From `PLANNED`, `AWAITING_APPROVAL`, `AWAITING_CLARIFICATION`. |

Realtime: subscribe (browser, user session) to `postgres_changes` on `workflows`, `workflow_steps`, `approvals` filtered by `workflow_id`/`id`.

## Approvals

```mermaid
sequenceDiagram
  actor A as Analyst (requester)
  actor B as Admin (approver)
  participant API
  participant DB as Supabase
  A->>API: POST /workflows/:id/execute
  API->>DB: step needs approval: create pending approval (input hash, scope)
  API-->>A: AWAITING_APPROVAL
  B->>API: POST /workflows/:id/approve
  API->>DB: update approval (RLS: approver differs from requester, approvals:decide)
  DB-->>A: Realtime change, Continue appears
  A->>API: POST /workflows/:id/execute
  API->>DB: re-estimate scope, hash and scope still match
  API-->>A: COMPLETED
  Note over API,DB: If the scope or input changed, the approval is voided and a new one is created.
```

| GET | `/api/approvals` | pending approvals visible to the caller (`approvals:decide`) with workflow prompt, tool, scope, requester |

## Reports

| Method | Path | Result |
|---|---|---|
| GET | `/api/reports/:id` | report JSON |
| GET | `/api/reports/:id/export?format=csv\|json\|md` | file download; requires `reports:export`; audit event `report.exported` |
| POST | `/api/reports` | manual builder: `{kind, period, products?, idempotencyKey}` → creates the report through the same `generate_report` code path, returns `{id}` |

## Settings and audit

| Method | Path | Notes |
|---|---|---|
| GET | `/api/settings/fault` | `{mode}` |
| POST | `/api/settings/fault` | `{mode: off\|once\|persistent}`; requires `settings:fault`; audited |
| GET | `/api/audit/verify/:workflowId` | `{valid: boolean}` |

## Types (shared, see `src/engine/types.ts`)

`Workflow`, `Step` (`status`, `policy`, `input`, `output`, `deps`, `attempt_count`, `error_code`), `Approval`, `AuditEvent`, `PlanMeta`.

## Idempotency

* `plan`: `(user_id, idempotencyKey)` unique.
* `generate_report`: step-level key `sha256(workflowId:idx)`; manual builder uses its own `idempotencyKey`.
* `execute`: atomic claim (see `system-design.md` §5).
