-- Digital Home — Read-Only Supabase Staging Schema & RLS Verification Script
-- Run in the Staging Supabase SQL Editor AFTER applying:
--   supabase/migrations/20261204000001_initial_schema.sql
-- Safety: Strictly read-only SELECT verification queries.

-- 1. Verify all 7 required tables exist with Row Level Security enabled
select
  tablename,
  rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in (
    'site_settings',
    'products',
    'orders',
    'reviews',
    'faqs',
    'coupons',
    'media'
  )
order by tablename;

-- Expected: 7 rows, all with rls_enabled = true.

-- 2. Verify public.site_settings column count & column list (expected: 34 columns matching SiteSettings)
select
  count(*) as site_settings_column_count
from information_schema.columns
where table_schema = 'public'
  and table_name = 'site_settings';

select
  ordinal_position,
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'site_settings'
order by ordinal_position;

-- 3. Verify primary keys, unique constraints, and check constraints across all 7 tables
select
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type
from information_schema.table_constraints tc
where tc.table_schema = 'public'
  and tc.table_name in (
    'site_settings',
    'products',
    'orders',
    'reviews',
    'faqs',
    'coupons',
    'media'
  )
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 4. Verify query indexes across all 7 tables
select
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in (
    'site_settings',
    'products',
    'orders',
    'reviews',
    'faqs',
    'coupons',
    'media'
  )
order by tablename, indexname;

-- 5. Verify updated_at BEFORE UPDATE triggers (expected: 3 triggers)
select
  event_object_table as table_name,
  trigger_name,
  action_timing,
  event_manipulation
from information_schema.triggers
where trigger_schema = 'public'
order by event_object_table, trigger_name;

-- Expected triggers:
--   orders        -> trg_orders_updated_at
--   products      -> trg_products_updated_at
--   site_settings -> trg_site_settings_updated_at

-- 6. Verify helper functions (set_updated_at & is_admin_user) exist with pinned search_path
select
  p.proname as function_name,
  p.prosecdef as security_definer,
  p.proconfig as config_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('set_updated_at', 'is_admin_user')
order by p.proname;

-- Expected: security_definer = false (SECURITY INVOKER), config_settings includes search_path="".

-- 7. Verify RLS policies (zero permissive "using (true)" on admin mutations, zero anon orders read/write, zero anon coupons)
select
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
order by tablename, cmd, policyname;

-- 8. Verify default site_settings row exists
select
  id,
  site_name,
  default_theme,
  "activeThemeId",
  updated_at
from public.site_settings
where id = 'default';
