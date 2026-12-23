-- Digital Home: table access
-- Supabase no longer lets its API roles reach new tables by itself; the rights have to be written down.
-- Older projects gave every role every right instead. After this file, both have the same rights, and
-- only the ones the shop uses. Row Level Security still decides which rows somebody sees or changes.
--   anon: visitors. authenticated: signed-in customers and the admin. service_role: the shop's server.

grant usage on schema public to anon, authenticated, service_role;

revoke all on
  public.site_settings, public.products, public.reviews, public.faqs, public.media,
  public.coupons, public.orders, public.audit_events, public.idempotency_keys
  from anon, authenticated;

-- What everybody may see
grant select on
  public.site_settings, public.products, public.reviews, public.faqs, public.media
  to anon, authenticated;

-- What the admin changes in the admin area. The policies refuse everybody else.
grant insert, update, delete on
  public.site_settings, public.products, public.reviews, public.faqs, public.media
  to authenticated;
grant select, insert, update, delete on public.coupons to authenticated;

-- Customers read their own orders, the admin reads all and changes their status. Only the server
-- creates orders, and nobody deletes them.
grant select, update on public.orders to authenticated;

grant select on public.audit_events, public.idempotency_keys to authenticated;

-- The server. The audit log stays append-only, also for the server.
grant select, insert, update, delete on
  public.site_settings, public.products, public.reviews, public.faqs, public.media,
  public.coupons, public.orders, public.idempotency_keys
  to service_role;
grant select, insert on public.audit_events to service_role;
