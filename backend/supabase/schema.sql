-- Digital Home Canonical Supabase Schema & Row Level Security
-- Canonical location: backend/supabase/schema.sql (incremental migrations in supabase/migrations/).
-- Tables: site_settings, products, orders, reviews, faqs, coupons, media, audit_events, idempotency_keys

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Site Settings
create table if not exists public.site_settings (
  id text primary key default 'default',
  hero_headline text not null default 'All Your Favorite Subscriptions,',
  hero_highlight text not null default 'One Digital Home',
  hero_subtitle text not null default 'Premium streaming and AI plans, delivered instantly. Pay in BDT ৳ with bKash or Nagad—no international card required.',
  bkash_number text not null default '01700-000000',
  nagad_number text not null default '01800-000000',
  whatsapp_url text not null default 'https://wa.me/8801700000000',
  telegram_url text not null default 'https://t.me/digitalhome_support',
  facebook_url text not null default 'https://facebook.com/digitalhomebd',
  site_name text not null default 'Digital Home',
  site_tagline text not null default 'Instant Digital Subscriptions in Bangladesh',
  logo_url text,
  favicon_url text,
  default_theme text not null default 'system' check (default_theme in ('system', 'light', 'dark')),
  announcement_enabled boolean not null default false,
  announcement_text text not null default '',
  announcement_link text not null default '/products',
  show_floating_support boolean not null default true,
  hero_badge_delivery text not null default 'Instant 2–10 Min Delivery',
  hero_badge_payments text not null default 'bKash & Nagad Accepted',
  hero_cta_primary text not null default 'Explore Plans',
  hero_cta_secondary text not null default 'How It Works',
  why_choose_cards jsonb not null default '[]'::jsonb check (jsonb_typeof(why_choose_cards) = 'array'),
  how_it_works_steps jsonb not null default '[]'::jsonb check (jsonb_typeof(how_it_works_steps) = 'array'),
  show_why_choose_us boolean not null default true,
  show_how_it_works boolean not null default true,
  show_reviews boolean not null default true,
  show_popular_strip boolean not null default true,
  show_faq boolean not null default true,
  footer_about text not null default '',
  footer_copyright text not null default '',
  "activeThemeId" text not null default 'apple-pearlescent-light',
  "customThemes" jsonb not null default '[]'::jsonb check (jsonb_typeof("customThemes") = 'array'),
  updated_at timestamptz not null default now()
);

-- Idempotent column upgrades for existing site_settings installations
alter table public.site_settings add column if not exists site_name text not null default 'Digital Home';
alter table public.site_settings add column if not exists site_tagline text not null default 'Instant Digital Subscriptions in Bangladesh';
alter table public.site_settings add column if not exists logo_url text;
alter table public.site_settings add column if not exists favicon_url text;
alter table public.site_settings add column if not exists default_theme text not null default 'system' check (default_theme in ('system', 'light', 'dark'));
alter table public.site_settings add column if not exists announcement_enabled boolean not null default false;
alter table public.site_settings add column if not exists announcement_text text not null default '';
alter table public.site_settings add column if not exists announcement_link text not null default '/products';
alter table public.site_settings add column if not exists show_floating_support boolean not null default true;
alter table public.site_settings add column if not exists hero_badge_delivery text not null default 'Instant 2–10 Min Delivery';
alter table public.site_settings add column if not exists hero_badge_payments text not null default 'bKash & Nagad Accepted';
alter table public.site_settings add column if not exists hero_cta_primary text not null default 'Explore Plans';
alter table public.site_settings add column if not exists hero_cta_secondary text not null default 'How It Works';
alter table public.site_settings add column if not exists why_choose_cards jsonb not null default '[]'::jsonb;
alter table public.site_settings add column if not exists how_it_works_steps jsonb not null default '[]'::jsonb;
alter table public.site_settings add column if not exists show_why_choose_us boolean not null default true;
alter table public.site_settings add column if not exists show_how_it_works boolean not null default true;
alter table public.site_settings add column if not exists show_reviews boolean not null default true;
alter table public.site_settings add column if not exists show_popular_strip boolean not null default true;
alter table public.site_settings add column if not exists show_faq boolean not null default true;
alter table public.site_settings add column if not exists footer_about text not null default '';
alter table public.site_settings add column if not exists footer_copyright text not null default '';

drop trigger if exists trg_site_settings_updated_at on public.site_settings;
create trigger trg_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

-- 2. Subscription Products (variants stored as JSONB array for atomic CMS updates)
create table if not exists public.products (
  id text primary key,
  slug text not null unique,
  name text not null,
  short_name text not null,
  category text not null check (category in ('Streaming', 'AI & Productivity', 'Music & Audio')),
  tagline text not null default '',
  description text not null default '',
  starting_price_bdt integer not null check (starting_price_bdt >= 0),
  billing_cycle_label text not null default '/mo',
  brand_color text not null default '#4F46E5',
  brand_gradient text not null default 'from-indigo-500 via-violet-600 to-purple-700',
  glow_color text not null default 'rgba(79, 70, 229, 0.32)',
  icon_key text not null check (icon_key in ('netflix', 'crunchyroll', 'prime', 'chatgpt', 'claude', 'gemini', 'spotify')),
  icon_url text,
  thumbnail_url text,
  badge text,
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  variants jsonb not null default '[]'::jsonb check (jsonb_typeof(variants) = 'array' and jsonb_array_length(variants) > 0),
  shared_copy jsonb,
  private_copy jsonb,
  is_featured boolean not null default true,
  is_active boolean not null default true,
  stock_status text not null default 'in_stock' check (stock_status in ('in_stock', 'low_stock')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_slug on public.products (slug);
create index if not exists idx_products_active on public.products (is_active);
create index if not exists idx_products_sort_order on public.products (sort_order asc, created_at asc);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- 3. Customer Orders (bKash / Nagad TrxID verification)
create table if not exists public.orders (
  id text primary key default ('ord_' || replace(gen_random_uuid()::text, '-', '')),
  order_number text not null unique,
  customer_id text,
  customer_name text not null,
  customer_email text not null default '',
  whatsapp_number text not null,
  payment_method text not null check (payment_method in ('bkash', 'nagad')),
  sender_number text not null default '',
  transaction_id text not null,
  plan_summary text not null default '',
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  total_bdt integer not null check (total_bdt >= 0),
  status text not null default 'pending' check (status in ('pending', 'delivered', 'cancelled')),
  admin_note text,
  n8n_webhook_dispatched boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists customer_id text;

create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_transaction_id on public.orders (transaction_id);
create index if not exists idx_orders_customer_id on public.orders (customer_id);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- 4. Verified Customer Reviews
create table if not exists public.reviews (
  id text primary key,
  customer_name text not null,
  initials text not null,
  city text not null default 'Dhaka',
  rating integer not null default 5 check (rating in (4, 5)),
  plan_tag text not null,
  product_slug text not null default '',
  comment text not null,
  verified boolean not null default true,
  avatar_gradient text not null default 'from-indigo-500 to-violet-600',
  created_at timestamptz not null default now()
);

create index if not exists idx_reviews_created_at on public.reviews (created_at desc);
create index if not exists idx_reviews_product_slug on public.reviews (product_slug);

-- 5. Landing Page FAQs
create table if not exists public.faqs (
  id text primary key,
  question text not null,
  answer text not null,
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_faqs_sort_order on public.faqs (sort_order asc);

-- 6. Promotional Coupons (admin-managed; never publicly enumerable)
create table if not exists public.coupons (
  id text primary key,
  code text not null unique,
  discount_type text not null check (discount_type in ('percent', 'fixed_bdt')),
  discount_value integer not null check (
    discount_value > 0
    and (
      (discount_type = 'percent' and discount_value <= 90)
      or (discount_type = 'fixed_bdt' and discount_value <= 100000)
    )
  ),
  min_order_bdt integer not null default 0 check (min_order_bdt >= 0 and min_order_bdt <= 1000000),
  expires_at text,
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.coupons add column if not exists max_uses integer check (max_uses is null or max_uses > 0);
alter table public.coupons add column if not exists used_count integer not null default 0 check (used_count >= 0);

create index if not exists idx_coupons_code on public.coupons (code);
create index if not exists idx_coupons_active_code on public.coupons (code, is_active);

-- 7. Uploaded Media Metadata Registry
create table if not exists public.media (
  id text primary key default ('med_' || replace(gen_random_uuid()::text, '-', '')),
  filename text not null unique,
  url text not null,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  created_at timestamptz not null default now()
);

create index if not exists idx_media_created_at on public.media (created_at desc);

-- Enable Row Level Security across all 7 tables
alter table public.site_settings enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;
alter table public.faqs enable row level security;
alter table public.coupons enable row level security;
alter table public.media enable row level security;

-- Explicit Admin Claim Helper (reads tamper-resistant app_metadata.role, never user_metadata)
create or replace function public.is_admin_user()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    ((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin',
    false
  );
$$;

-- Public Read Policies (catalog, settings, reviews, faqs, media)
drop policy if exists "Public read site_settings" on public.site_settings;
create policy "Public read site_settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read products" on public.products;
create policy "Public read products"
  on public.products for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Public read reviews" on public.reviews;
create policy "Public read reviews"
  on public.reviews for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read faqs" on public.faqs;
create policy "Public read faqs"
  on public.faqs for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Public read media" on public.media;
create policy "Public read media"
  on public.media for select
  to anon, authenticated
  using (true);

-- Public Checkout Insert Policy on orders (insert-only; zero public SELECT/UPDATE/DELETE)
drop policy if exists "Public insert orders" on public.orders;
create policy "Public insert orders"
  on public.orders for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and n8n_webhook_dispatched = false
  );

-- Explicit Admin-Only Full Access Policies ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
drop policy if exists "Admin all site_settings" on public.site_settings;
create policy "Admin all site_settings"
  on public.site_settings for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin all products" on public.products;
create policy "Admin all products"
  on public.products for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin all orders" on public.orders;
create policy "Admin all orders"
  on public.orders for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin all reviews" on public.reviews;
create policy "Admin all reviews"
  on public.reviews for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin all faqs" on public.faqs;
create policy "Admin all faqs"
  on public.faqs for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin all coupons" on public.coupons;
create policy "Admin all coupons"
  on public.coupons for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin all media" on public.media;
create policy "Admin all media"
  on public.media for all
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- Seed Default Site Settings row
insert into public.site_settings (id)
values ('default')
on conflict (id) do nothing;

-- Single-transaction atomic Order creation + Coupon redemption RPC (service_role only)
create or replace function public.create_order_with_coupon_atomic(
  p_id text,
  p_order_number text,
  p_customer_id text,
  p_customer_name text,
  p_customer_email text,
  p_whatsapp_number text,
  p_payment_method text,
  p_sender_number text,
  p_transaction_id text,
  p_plan_summary text,
  p_items jsonb,
  p_subtotal_bdt integer,
  p_coupon_code text default null,
  p_admin_note text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coupon public.coupons%rowtype;
  v_clean_code text := upper(btrim(coalesce(p_coupon_code, '')));
  v_today_iso text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  v_discount integer := 0;
  v_bounded_pct integer;
  v_final_total integer := greatest(1, coalesce(p_subtotal_bdt, 0));
  v_inserted public.orders%rowtype;
begin
  if v_clean_code <> '' then
    select *
      into v_coupon
      from public.coupons
     where upper(code) = v_clean_code
       and is_active = true
     for update;

    if found then
      if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
        raise exception 'COUPON_EXHAUSTED' using errcode = 'P0001';
      end if;

      if p_subtotal_bdt >= v_coupon.min_order_bdt
         and (v_coupon.expires_at is null or left(v_coupon.expires_at, 10) >= v_today_iso)
      then
        if v_coupon.discount_type = 'percent' then
          v_bounded_pct := greatest(1, least(95, v_coupon.discount_value));
          v_discount := round((p_subtotal_bdt::numeric * v_bounded_pct::numeric) / 100.0)::integer;
        else
          v_discount := v_coupon.discount_value;
        end if;
        v_discount := greatest(0, least(greatest(0, p_subtotal_bdt - 1), v_discount));

        if v_discount > 0 then
          update public.coupons
             set used_count = used_count + 1
           where id = v_coupon.id;
          v_final_total := greatest(1, p_subtotal_bdt - v_discount);
        end if;
      end if;
    end if;
  end if;

  insert into public.orders (
    id,
    order_number,
    customer_id,
    customer_name,
    customer_email,
    whatsapp_number,
    payment_method,
    sender_number,
    transaction_id,
    plan_summary,
    items,
    total_bdt,
    status,
    admin_note,
    n8n_webhook_dispatched
  ) values (
    p_id,
    p_order_number,
    p_customer_id,
    p_customer_name,
    coalesce(p_customer_email, ''),
    p_whatsapp_number,
    p_payment_method,
    coalesce(p_sender_number, ''),
    p_transaction_id,
    coalesce(p_plan_summary, ''),
    coalesce(p_items, '[]'::jsonb),
    v_final_total,
    'pending',
    p_admin_note,
    false
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

revoke all on function public.create_order_with_coupon_atomic(
  text, text, text, text, text, text, text, text, text, text, jsonb, integer, text, text
) from public, anon, authenticated;

grant execute on function public.create_order_with_coupon_atomic(
  text, text, text, text, text, text, text, text, text, text, jsonb, integer, text, text
) to service_role;

-- =============================================================================
-- Phase 4 Database Fortress (Synced from 20261208000002_security_fortress.sql)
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
