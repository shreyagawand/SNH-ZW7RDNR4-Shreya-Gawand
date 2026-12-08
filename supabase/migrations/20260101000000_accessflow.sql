-- AccessFlow schema. Authoritative description: docs/database-design.md
create extension if not exists pgcrypto with schema extensions;

-- ---------- identity & permissions ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('viewer','analyst','admin')),
  created_at timestamptz not null default now()
);
create table public.role_permissions (
  role text not null check (role in ('viewer','analyst','admin')),
  permission text not null,
  primary key (role, permission)
);
insert into public.role_permissions (role, permission) values
  ('viewer','transactions:read'),('viewer','products:read'),('viewer','reports:read'),
  ('analyst','transactions:read'),('analyst','products:read'),('analyst','reports:read'),
  ('analyst','transactions:read_gateway'),('analyst','reports:create'),('analyst','reports:export'),('analyst','transactions:flag'),
  ('admin','transactions:read'),('admin','products:read'),('admin','reports:read'),
  ('admin','transactions:read_gateway'),('admin','reports:create'),('admin','reports:export'),('admin','transactions:flag'),
  ('admin','transactions:delete'),('admin','approvals:decide'),('admin','audit:read_all'),('admin','settings:fault');

create function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles pr join role_permissions rp on rp.role = pr.role
    where pr.id = auth.uid() and rp.permission = p)
$$;

-- ---------- application data ----------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null unique,
  category text not null,
  unit_price_cents int not null
);
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  amount_cents int not null check (amount_cents >= 0),
  discount_cents int not null default 0 check (discount_cents >= 0),
  quantity int not null default 1 check (quantity > 0),
  currency text not null default 'INR',
  status text not null check (status in ('succeeded','failed','pending','refunded')),
  failure_code text,
  failure_reason text,
  product_id uuid not null references public.products,
  customer_ref text not null,
  flagged boolean not null default false,
  flag_note text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'failed') = (failure_reason is not null))
);
create index tx_created on public.transactions (created_at desc);
create index tx_status_created on public.transactions (status, created_at desc);
create index tx_product_created on public.transactions (product_id, created_at desc);
create index tx_failure_reason on public.transactions (failure_reason) where status = 'failed';
create index tx_flagged on public.transactions (flagged) where flagged;

create table public.transaction_events (
  id bigserial primary key,
  transaction_id uuid not null references public.transactions on delete cascade,
  type text not null,
  gateway_message text,
  created_at timestamptz not null default now()
);
create index tx_events_tx on public.transaction_events (transaction_id, created_at);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles,
  workflow_id uuid,
  kind text not null check (kind in ('failure_analysis','period_report','product_comparison')),
  title text not null,
  period_from timestamptz not null,
  period_to timestamptz not null,
  content jsonb not null,
  content_hash text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index reports_created on public.reports (created_at desc);

-- ---------- workflow state (written by the server with the service role) ----------
create table public.workflows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles,
  prompt text not null,
  ui_context jsonb not null default '{}',
  goal jsonb,
  status text not null check (status in ('DRAFT','AWAITING_CLARIFICATION','PLANNED','AWAITING_APPROVAL','RUNNING','PARTIALLY_COMPLETED','COMPLETED','FAILED','BLOCKED','REJECTED','CANCELLED')),
  provider text,
  clarification jsonb,
  clarification_rounds int not null default 0,
  plan_meta jsonb,
  error_code text,
  error_message text,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index workflows_user_created on public.workflows (user_id, created_at desc);

create table public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows on delete cascade,
  idx int not null,
  tool text not null,
  description text not null,
  input jsonb not null,
  output jsonb,
  deps int[] not null default '{}',
  required_permission text,
  status text not null check (status in ('PENDING','BLOCKED','AWAITING_APPROVAL','RUNNING','EXECUTED','VERIFIED','UNCERTAIN','FAILED','SKIPPED')),
  policy jsonb not null default '{}',
  attempt_count int not null default 0,
  error_code text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  unique (workflow_id, idx)
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows on delete cascade,
  step_id uuid not null references public.workflow_steps on delete cascade,
  requested_by uuid not null references public.profiles,
  decided_by uuid references public.profiles,
  status text not null default 'pending' check (status in ('pending','approved','rejected','void')),
  reason text,
  input_hash text not null,
  scope jsonb not null default '{}',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index approvals_status on public.approvals (status);

create table public.audit_events (
  id bigserial primary key,
  workflow_id uuid,
  step_id uuid,
  actor_id uuid,
  event_type text not null,
  message text not null,
  metadata jsonb not null default '{}',
  prev_hash text not null,
  hash text not null,
  created_at timestamptz not null default now()
);
create index audit_wf on public.audit_events (workflow_id, id);

create table public.app_settings (key text primary key, value text not null);
insert into public.app_settings values ('fault_mode','off');

-- ---------- audit hash chain ----------
create function public.audit_row_hash(prev text, wf uuid, et text, msg text, meta jsonb, ts timestamptz)
returns text language sql immutable set search_path = public, extensions as $$
  select encode(digest(prev || coalesce(wf::text,'') || et || msg || meta::text
         || to_char(ts at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US'), 'sha256'), 'hex')
$$;

create function public.audit_chain() returns trigger
language plpgsql set search_path = public, extensions as $$
declare p text;
begin
  perform pg_advisory_xact_lock(hashtext(coalesce(new.workflow_id::text, 'global')));
  select hash into p from audit_events where workflow_id is not distinct from new.workflow_id order by id desc limit 1;
  new.prev_hash := coalesce(p, 'genesis');
  new.created_at := coalesce(new.created_at, now());
  new.hash := audit_row_hash(new.prev_hash, new.workflow_id, new.event_type, new.message, new.metadata, new.created_at);
  return new;
end $$;
create trigger audit_chain_trg before insert on public.audit_events
  for each row execute function public.audit_chain();

create function public.verify_audit_chain(wf uuid) returns boolean
language plpgsql stable set search_path = public, extensions as $$
declare r record; expected_prev text := 'genesis';
begin
  for r in select * from audit_events where workflow_id is not distinct from wf order by id loop
    if r.prev_hash <> expected_prev then return false; end if;
    if r.hash <> audit_row_hash(r.prev_hash, r.workflow_id, r.event_type, r.message, r.metadata, r.created_at) then return false; end if;
    expected_prev := r.hash;
  end loop;
  return true;
end $$;

-- ---------- query functions (security invoker => RLS applies; typed params, no dynamic SQL) ----------
create function public.count_transactions(p_from timestamptz, p_to timestamptz, p_status text,
  p_product uuid[], p_flagged boolean, p_q text) returns bigint
language sql stable as $$
  select count(*) from transactions t
  where (p_from is null or t.created_at >= p_from) and (p_to is null or t.created_at < p_to)
    and (p_status is null or t.status = p_status)
    and (p_product is null or t.product_id = any(p_product))
    and (p_flagged is null or t.flagged = p_flagged)
    and (p_q is null or position(lower(p_q) in lower(t.reference)) > 0)
$$;

create function public.tx_group(p_from timestamptz, p_to timestamptz, p_status text, p_product uuid[], p_field text)
returns table (k text, n bigint) language plpgsql stable as $$
begin
  if p_field not in ('failure_reason','status','product') then raise exception 'invalid group field %', p_field; end if;
  return query
    select case p_field when 'failure_reason' then coalesce(t.failure_reason,'none')
                        when 'status' then t.status else p.name end, count(*)
    from transactions t join products p on p.id = t.product_id
    where t.created_at >= p_from and t.created_at < p_to
      and (p_status is null or t.status = p_status)
      and (p_product is null or t.product_id = any(p_product))
    group by 1 order by 2 desc, 1;
end $$;

create function public.tx_stats(p_from timestamptz, p_to timestamptz, p_product uuid[])
returns table (total bigint, succeeded bigint, failed bigint, pending bigint, refunded bigint, volume_cents bigint)
language sql stable as $$
  select count(*),
    count(*) filter (where status='succeeded'), count(*) filter (where status='failed'),
    count(*) filter (where status='pending'), count(*) filter (where status='refunded'),
    coalesce(sum(amount_cents - discount_cents) filter (where status='succeeded'),0)::bigint
  from transactions
  where created_at >= p_from and created_at < p_to and (p_product is null or product_id = any(p_product))
$$;

create function public.tx_daily(p_from timestamptz, p_to timestamptz, p_product uuid[], p_tz text)
returns table (day date, total bigint, failed bigint) language sql stable as $$
  select (created_at at time zone p_tz)::date, count(*), count(*) filter (where status='failed')
  from transactions
  where created_at >= p_from and created_at < p_to and (p_product is null or product_id = any(p_product))
  group by 1 order by 1
$$;

create function public.product_metrics(p_from timestamptz, p_to timestamptz, p_product uuid[])
returns table (product_id uuid, name text, sku text, units bigint, orders bigint, gross_cents bigint,
  discount_cents bigint, refunded_cents bigint, net_cents bigint, failed_count bigint)
language sql stable as $$
  select p.id, p.name, p.sku,
    coalesce(sum(t.quantity) filter (where t.status='succeeded'),0)::bigint,
    count(t.id) filter (where t.status='succeeded'),
    coalesce(sum(t.amount_cents) filter (where t.status='succeeded'),0)::bigint,
    coalesce(sum(t.discount_cents) filter (where t.status='succeeded'),0)::bigint,
    coalesce(sum(t.amount_cents) filter (where t.status='refunded'),0)::bigint,
    (coalesce(sum(t.amount_cents) filter (where t.status='succeeded'),0)
     - coalesce(sum(t.discount_cents) filter (where t.status='succeeded'),0)
     - coalesce(sum(t.amount_cents) filter (where t.status='refunded'),0))::bigint,
    count(t.id) filter (where t.status='failed')
  from products p
  left join transactions t on t.product_id = p.id and t.created_at >= p_from and t.created_at < p_to
  where p_product is null or p.id = any(p_product)
  group by p.id order by p.name
$$;

-- soft delete: documented SECURITY DEFINER exception, explicit permission check
create function public.archive_transactions(ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_perm('transactions:delete') then raise exception 'permission denied' using errcode = '42501'; end if;
  update transactions set archived_at = now() where id = any(ids) and archived_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_events enable row level security;
alter table public.reports enable row level security;
alter table public.workflows enable row level security;
alter table public.workflow_steps enable row level security;
alter table public.approvals enable row level security;
alter table public.audit_events enable row level security;
alter table public.app_settings enable row level security;

create policy profiles_read on public.profiles for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);
create policy products_read on public.products for select to authenticated using (has_perm('products:read'));
create policy tx_read on public.transactions for select to authenticated using (has_perm('transactions:read') and archived_at is null);
create policy tx_flag on public.transactions for update to authenticated
  using (has_perm('transactions:flag') and archived_at is null) with check (has_perm('transactions:flag'));
create policy tx_events_read on public.transaction_events for select to authenticated using (has_perm('transactions:read_gateway'));
create policy reports_read on public.reports for select to authenticated using (has_perm('reports:read'));
create policy reports_create on public.reports for insert to authenticated
  with check (has_perm('reports:create') and owner_id = auth.uid());
create policy workflows_read on public.workflows for select to authenticated
  using (user_id = auth.uid() or has_perm('audit:read_all'));
create policy steps_read on public.workflow_steps for select to authenticated
  using (exists (select 1 from workflows w where w.id = workflow_id and (w.user_id = auth.uid() or has_perm('audit:read_all'))));
create policy approvals_read on public.approvals for select to authenticated
  using (requested_by = auth.uid() or has_perm('approvals:decide'));
create policy approvals_decide on public.approvals for update to authenticated
  using (has_perm('approvals:decide') and requested_by <> auth.uid() and status = 'pending')
  with check (decided_by = auth.uid() and status in ('approved','rejected'));
create policy audit_read on public.audit_events for select to authenticated
  using (exists (select 1 from workflows w where w.id = workflow_id and (w.user_id = auth.uid() or has_perm('audit:read_all')))
         or (workflow_id is null and has_perm('audit:read_all')));
create policy settings_read on public.app_settings for select to authenticated using (true);

-- column-level and append-only guards
revoke insert, update, delete, truncate on public.transactions from authenticated, anon;
grant update (flagged, flag_note) on public.transactions to authenticated;
revoke insert, update, delete, truncate on public.approvals from authenticated, anon;
grant update (status, decided_by, reason, resolved_at) on public.approvals to authenticated;
revoke update, delete, truncate on public.audit_events from public, anon, authenticated, service_role;
revoke insert, update, delete, truncate on public.workflows, public.workflow_steps, public.app_settings,
  public.profiles, public.role_permissions, public.products, public.transaction_events from authenticated, anon;
revoke update, delete, truncate on public.reports from authenticated, anon;
revoke all on public.audit_events from anon;
revoke execute on function public.archive_transactions(uuid[]) from anon, public;
grant execute on function public.archive_transactions(uuid[]) to authenticated;

alter publication supabase_realtime add table public.workflows, public.workflow_steps, public.approvals, public.audit_events;
