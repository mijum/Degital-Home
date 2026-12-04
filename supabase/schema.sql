-- Digital Home Supabase Schema & Row Level Security
-- Keep supabase/schema.sql and backend/supabase/schema.sql synchronized.
-- Tables: site_settings, products, orders, reviews, faqs, coupons, media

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

create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_transaction_id on public.orders (transaction_id);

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
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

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
