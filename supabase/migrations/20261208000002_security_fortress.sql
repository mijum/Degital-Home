-- =============================================================================
-- Digital Home — Phase 4 Database Fortress Migration (OWASP ASVS 5.0 Level 2/3)
-- 1. Automatic RLS DDL Event Trigger on public schema (ensure_rls_on_ddl)
-- 2. Append-Only Tamper-Evident Audit Log (public.audit_events) with 3 layers
-- 3. Claim-First Payment Idempotency (public.idempotency_keys) & Unique TrxID
-- 4. Anti-IDOR Customer Ownership RLS & Column-Level Security
-- =============================================================================

-- 1. Auto-Enable RLS on Any Future Table in public Schema via DDL Event Trigger
create or replace function public.auto_enable_rls_on_new_tables()
returns event_trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_obj record;
begin
  for v_obj in
    select *
      from pg_catalog.pg_event_trigger_ddl_commands()
     where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
       and schema_name = 'public'
  loop
    execute pg_catalog.format('alter table %s enable row level security', v_obj.object_identity);
  end loop;
end;
$$;

revoke all on function public.auto_enable_rls_on_new_tables() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_event_trigger where evtname = 'ensure_rls_on_ddl'
  ) then
    create event trigger ensure_rls_on_ddl
      on ddl_command_end
      when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      execute function public.auto_enable_rls_on_new_tables();
  end if;
exception
  when insufficient_privilege then
    raise notice 'Skipping event trigger creation (requires superuser on managed Postgres).';
end;
$$;

-- 2. Append-Only Tamper-Evident Audit Log Table (public.audit_events)
create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  actor_id text,
  actor_role text not null default 'system',
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id text,
  ip_hash text,
  before_state jsonb,
  after_state jsonb,
  prev_hash text not null default repeat('0', 64),
  event_hash text not null
);

create index if not exists idx_audit_events_occurred_at on public.audit_events (occurred_at desc);
create index if not exists idx_audit_events_table_record on public.audit_events (table_name, record_id);

alter table public.audit_events enable row level security;

-- Admin-only SELECT policy on audit_events; zero UPDATE/DELETE policies
drop policy if exists "Admin read audit_events" on public.audit_events;
create policy "Admin read audit_events"
  on public.audit_events for select
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- Layer 1 & 2: BEFORE UPDATE OR DELETE row trigger + BEFORE TRUNCATE statement trigger
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'AUDIT_LOG_IMMUTABLE: % is strictly prohibited on public.audit_events', tg_op
    using errcode = '42501';
end;
$$;

revoke all on function public.prevent_audit_log_mutation() from public, anon, authenticated;

drop trigger if exists trg_audit_events_no_update_delete on public.audit_events;
create trigger trg_audit_events_no_update_delete
  before update or delete on public.audit_events
  for each row execute function public.prevent_audit_log_mutation();

drop trigger if exists trg_audit_events_no_truncate on public.audit_events;
create trigger trg_audit_events_no_truncate
  before truncate on public.audit_events
  for each statement execute function public.prevent_audit_log_mutation();

-- Layer 3: Database privilege lockdown on public.audit_events
revoke update, delete, truncate on public.audit_events from public, anon, authenticated, service_role;
grant select on public.audit_events to authenticated, service_role;
grant insert on public.audit_events to service_role;

-- Automatic Tamper-Evident Audit Trigger Function for High-Risk Tables
create or replace function public.record_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id text := coalesce((select auth.uid())::text, current_setting('request.jwt.claim.sub', true), 'system');
  v_actor_role text := coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), 'authenticated');
  v_record_id text;
  v_before jsonb := null;
  v_after jsonb := null;
  v_prev_hash text;
  v_event_hash text;
begin
  if tg_op = 'INSERT' then
    v_after := to_jsonb(new);
    v_record_id := coalesce(v_after ->> 'id', '');
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);
    v_record_id := coalesce(v_after ->> 'id', v_before ->> 'id', '');
  elsif tg_op = 'DELETE' then
    v_before := to_jsonb(old);
    v_record_id := coalesce(v_before ->> 'id', '');
  end if;

  select coalesce(
    (select event_hash from public.audit_events order by occurred_at desc, id desc limit 1),
    repeat('0', 64)
  ) into v_prev_hash;

  v_event_hash := encode(
    extensions.digest(
      v_prev_hash || '|' || tg_table_name || '|' || tg_op || '|' || coalesce(v_record_id, '') || '|' || coalesce(v_after::text, v_before::text, ''),
      'sha256'
    ),
    'hex'
  );

  insert into public.audit_events (
    actor_id,
    actor_role,
    action,
    table_name,
    record_id,
    before_state,
    after_state,
    prev_hash,
    event_hash
  ) values (
    v_actor_id,
    v_actor_role,
    tg_op,
    tg_table_name,
    v_record_id,
    v_before,
    v_after,
    v_prev_hash,
    v_event_hash
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.record_audit_event() from public, anon, authenticated;

drop trigger if exists trg_audit_orders on public.orders;
create trigger trg_audit_orders
  after insert or update or delete on public.orders
  for each row execute function public.record_audit_event();

drop trigger if exists trg_audit_products on public.products;
create trigger trg_audit_products
  after insert or update or delete on public.products
  for each row execute function public.record_audit_event();

drop trigger if exists trg_audit_site_settings on public.site_settings;
create trigger trg_audit_site_settings
  after insert or update or delete on public.site_settings
  for each row execute function public.record_audit_event();

drop trigger if exists trg_audit_coupons on public.coupons;
create trigger trg_audit_coupons
  after insert or update or delete on public.coupons
  for each row execute function public.record_audit_event();

-- 3. Claim-First Payment Idempotency Registry (public.idempotency_keys)
create table if not exists public.idempotency_keys (
  caller_id text not null,
  idempotency_key text not null,
  request_hash text not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'failed')),
  response_status integer,
  response_body jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (caller_id, idempotency_key)
);

alter table public.idempotency_keys enable row level security;

drop policy if exists "Admin read idempotency_keys" on public.idempotency_keys;
create policy "Admin read idempotency_keys"
  on public.idempotency_keys for select
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- Unique Normalized (payment_method, upper(btrim(transaction_id))) Constraint on orders
create unique index if not exists idx_orders_unique_payment_trx
  on public.orders (payment_method, upper(btrim(transaction_id)));

-- 4. Anti-IDOR Customer Ownership RLS Policy & Column-Level Security on orders
drop policy if exists "Customer read own orders" on public.orders;
create policy "Customer read own orders"
  on public.orders for select
  to authenticated
  using (customer_id is not null and customer_id = ((select auth.uid())::text));

-- Column-Level Security: prevent anon/authenticated roles from mutating orders directly
revoke update, delete, truncate on public.orders from anon;
revoke delete, truncate on public.orders from authenticated;
