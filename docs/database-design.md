# AccessFlow: Database Design (Supabase / PostgreSQL)

Authoritative schema. Implemented in `supabase/migrations/`. RLS is enabled on every table. `has_perm(p)` is a `SECURITY DEFINER STABLE` function: true when `auth.uid()`'s role holds permission `p`.

## Entity relationships

```mermaid
erDiagram
  PROFILES ||--o{ WORKFLOWS : owns
  PROFILES ||--o{ REPORTS : owns
  PROFILES }o--o{ ROLE_PERMISSIONS : "role grants"
  PRODUCTS ||--o{ TRANSACTIONS : "sold as"
  TRANSACTIONS ||--o{ TRANSACTION_EVENTS : "gateway log"
  WORKFLOWS ||--o{ WORKFLOW_STEPS : contains
  WORKFLOWS ||--o{ APPROVALS : "needs"
  WORKFLOW_STEPS ||--o{ APPROVALS : "gated by"
  WORKFLOWS ||--o{ AUDIT_EVENTS : records
  WORKFLOWS |o--o{ REPORTS : produces
  PROFILES {
    uuid id PK
    text role "viewer, analyst, admin"
  }
  TRANSACTIONS {
    uuid id PK
    text reference UK
    text status
    text failure_reason
    bool flagged
    timestamptz archived_at
  }
  WORKFLOWS {
    uuid id PK
    text prompt
    jsonb goal
    text status
    jsonb plan_meta
  }
  WORKFLOW_STEPS {
    uuid id PK
    int idx
    text tool
    text status
    int_array deps
  }
  APPROVALS {
    uuid id PK
    text status
    text input_hash
    jsonb scope
  }
  AUDIT_EVENTS {
    bigint id PK
    text prev_hash
    text hash
  }
```

## Tables

**profiles** `id uuid pk → auth.users`, `name text`, `role text check in (viewer, analyst, admin)`, `created_at`. Select: any authenticated user (names for approvals). No client writes.

**role_permissions** `(role, permission)` pk. Select: authenticated. Seeded by migration (matrix in `spec-doc.md` §2).

**products** `id uuid pk`, `sku text unique`, `name text unique`, `category text`, `unit_price_cents int`. Select: `has_perm('products:read')`.

**transactions** `id uuid pk`, `reference text unique` (e.g. `TXN-100234`), `amount_cents int` (line total before discount), `discount_cents int`, `quantity int`, `currency text default 'INR'`, `status text check in (succeeded, failed, pending, refunded)`, `failure_code text null`, `failure_reason text null` (normalized category), `product_id → products`, `customer_ref text` (opaque, e.g. `cust_7f3a`), `flagged bool default false`, `flag_note text`, `archived_at timestamptz null`, `created_at timestamptz`.
Check: `status='failed'` ⇔ `failure_reason is not null`.
Select: `has_perm('transactions:read') and archived_at is null`. Update (flag): `has_perm('transactions:flag')`: column-level: only `flagged, flag_note` via grant; archive: `has_perm('transactions:delete')` via the `archive_transactions` RPC (security invoker, checks perm, updates `archived_at`). Revoke default UPDATE; grant UPDATE(flagged, flag_note) to `authenticated`, and a policy per permission. Archive RPC is `SECURITY DEFINER` after an explicit `has_perm` check (documented exception).
Indexes: `(created_at desc)`, `(status, created_at desc)`, `(product_id, created_at desc)`, partial `(failure_reason) where status='failed'`, `(flagged) where flagged`.

**transaction_events** `id bigserial pk`, `transaction_id → transactions`, `type text`, `gateway_message text`, `created_at`. Select: `has_perm('transactions:read_gateway')`. (Viewers get zero rows: field-level redaction by construction.) Index `(transaction_id, created_at)`.

**reports** `id uuid pk`, `owner_id → profiles`, `workflow_id uuid null`, `kind text check in (failure_analysis, period_report, product_comparison)`, `title text`, `period_from timestamptz`, `period_to timestamptz`, `content jsonb` (typed blocks), `content_hash text`, `idempotency_key text unique`, `created_at`. Select: `has_perm('reports:read')`. Insert: `has_perm('reports:create') and owner_id = auth.uid()`.

**workflows** `id uuid pk`, `user_id → profiles`, `prompt text`, `ui_context jsonb`, `goal jsonb null`, `status text`, `provider text null`, `clarification jsonb null`, `clarification_rounds int default 0`, `plan_meta jsonb null` (`agentSteps`, `manualClicks`, `manualPath[]`, `promptInteractions`), `error_code text`, `error_message text`, `idempotency_key text`, `created_at, started_at, completed_at, updated_at`. Unique `(user_id, idempotency_key)`. Select: `user_id = auth.uid() or has_perm('audit:read_all')`. Writes: service role only.

**workflow_steps** `id uuid pk`, `workflow_id → workflows on delete cascade`, `idx int`, `tool text`, `description text`, `input jsonb`, `output jsonb null`, `deps int[]`, `required_permission text null`, `status text`, `policy jsonb` (`{decision, reason, scope}`), `attempt_count int`, `error_code, error_message`, `started_at, completed_at`. Unique `(workflow_id, idx)`. Select: via parent workflow visibility. Writes: service role.

**approvals** `id uuid pk`, `workflow_id`, `step_id`, `requested_by`, `decided_by null`, `status text check in (pending, approved, rejected, void)`, `reason text`, `input_hash text`, `scope jsonb`, `created_at, resolved_at`. Select: requester or `has_perm('approvals:decide')`. Update (decide): `has_perm('approvals:decide') and requested_by <> auth.uid() and status='pending'` (policy `with check` sets `decided_by = auth.uid()`). Insert: service role.

**audit_events** `id bigserial pk`, `workflow_id null`, `step_id null`, `actor_id null`, `event_type text`, `message text`, `metadata jsonb`, `prev_hash text`, `hash text`, `created_at`. Select: workflow owner or `has_perm('audit:read_all')`. `REVOKE UPDATE, DELETE` from every role; insert by service role. **Trigger** `BEFORE INSERT` sets `prev_hash` = hash of the latest event for the same `workflow_id` (or `'genesis'`) and `hash = encode(digest(prev_hash || workflow_id || event_type || message || metadata::text || created_at::text, 'sha256'), 'hex')`. Function `verify_audit_chain(wf uuid) returns bool` recomputes it.

**app_settings** `key text pk`, `value text`. Seed `fault_mode='off'`. Select: authenticated. Write: service role (API checks `settings:fault`).

## RPC functions (security invoker, so RLS applies; parameters are typed, no dynamic SQL)

* `tx_group(p_from, p_to, p_status, p_product uuid[], p_field text)` → `(key text, count bigint)`; `p_field` allowlisted (`failure_reason`, `status`, `product`) by a `CASE`, anything else raises.
* `tx_stats(p_from, p_to, p_product uuid[])` → one row: `total, succeeded, failed, pending, refunded, volume_cents` (succeeded only), plus `tx_daily(p_from,p_to,p_product)` → `(day date, total, failed)` in `APP_TIMEZONE` passed as `p_tz`.
* `product_metrics(p_from, p_to, p_product uuid[])` → per product: `units` (sum quantity, succeeded), `orders` (count succeeded), `gross_cents` (sum amount, succeeded), `discount_cents` (sum, succeeded), `refunded_cents` (sum amount, refunded), `net_cents = gross − discount − refunded`, `failed_count`.
* `count_transactions(p_from,p_to,p_status,p_product uuid[],p_flagged bool,p_q text)` used by tool verification and scope estimates.
* `archive_transactions(ids uuid[])`: see above.
* `has_perm(text)`.

Metric definitions (documented to avoid inconsistent comparisons): *units* = quantity on succeeded transactions; *orders* = succeeded transactions; *gross* = succeeded `amount_cents`; *discount* = succeeded `discount_cents`; *refunded* = `amount_cents` of refunded transactions; *net* = gross − discount − refunded; *success rate* = succeeded / (succeeded + failed).

## Realtime

`alter publication supabase_realtime add table workflows, workflow_steps, approvals, audit_events;`

## Seed data (`scripts/seed.ts`, deterministic, date-relative)

* 4 auth users (admin API, idempotent) + profiles.
* 6 products: Aurora Headphones, Nimbus Speaker, Pulse Watch, Orbit Charger, Lumen Lamp, Drift Backpack.
* 60 days of transactions ending now (APP_TIMEZONE), mulberry32 PRNG seed 42, ≈35–45/day, ≈14% failed with realistic category mix, 1–4 events each (failed ones carry a gateway message with code).
* **Today is overridden** to a documented distribution so the primary demo is predictable: 40 transactions so far today (timestamps spread between 00:00 and now), exactly 9 failed: `insufficient_funds` 4, `card_declined` 2, `gateway_timeout` 2, `issuer_unavailable` 1 → most common reason: insufficient funds (44%).
* Last month has at least 3 products with distinct metrics for comparison.
* Re-running the seed wipes and recreates transactional data (not users).
