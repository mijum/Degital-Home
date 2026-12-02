-- Digital Home Supabase Schema & Row Level Security
-- Keep supabase/schema.sql and backend/supabase/schema.sql synchronized.
-- Tables: site_settings, products, orders, reviews, faqs

create extension if not exists "pgcrypto";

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
  updated_at timestamptz not null default now()
);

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
  badge text,
  features jsonb not null default '[]'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  is_featured boolean not null default true,
  is_active boolean not null default true,
  stock_status text not null default 'in_stock' check (stock_status in ('in_stock', 'low_stock')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_slug on public.products (slug);
create index if not exists idx_products_active on public.products (is_active);

-- 3. Customer Orders (bKash / Nagad TrxID verification)
create table if not exists public.orders (
  id text primary key default ('ord_' || replace(gen_random_uuid()::text, '-', '')),
  order_number text not null unique,
  customer_name text not null,
  customer_email text not null default '',
  whatsapp_number text not null,
  payment_method text not null check (payment_method in ('bkash', 'nagad')),
  sender_number text not null default '',
  transaction_id text not null,
  plan_summary text not null default '',
  items jsonb not null default '[]'::jsonb,
  total_bdt integer not null check (total_bdt >= 0),
  status text not null default 'pending' check (status in ('pending', 'delivered', 'cancelled')),
  n8n_webhook_dispatched boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);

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

-- 5. Landing Page FAQs
create table if not exists public.faqs (
  id text primary key,
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.site_settings enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;
alter table public.faqs enable row level security;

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

-- Public Read Policies (catalog, settings, reviews, faqs)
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

-- Public Checkout Insert Policy on orders (insert-only; zero public SELECT/UPDATE/DELETE)
drop policy if exists "Public insert orders" on public.orders;
create policy "Public insert orders"
  on public.orders for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and n8n_webhook_dispatched = false
  );

-- Explicit Admin-Only Full Access Policies (app_metadata.role = 'admin')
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

-- Seed Default Site Settings row
insert into public.site_settings (id)
values ('default')
on conflict (id) do nothing;
