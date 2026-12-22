-- For serverless hosting (Vercel), where disk and memory do not last:
-- 1. Uploaded pictures live in a private storage bucket.
-- 2. Login and request limits are counted in a table that all server instances share.

-- Private: only the server (service role) reads and writes it. Visitors get pictures from
-- /api/uploads/[filename]. The limits repeat those of backend/lib/upload-security.ts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'uploads', 'uploads', false, 4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Keys are keyed hashes, so the table holds no addresses or emails. RLS is on without any policy:
-- nobody but the service role can read or change it.
create table if not exists public.rate_limits (
  key text primary key,
  hits integer not null default 0,
  reset_at timestamptz not null default now(),
  blocked_until timestamptz
);
create index if not exists idx_rate_limits_reset_at on public.rate_limits (reset_at);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

-- Counts one request and says whether it is still within p_max per window.
create or replace function public.rate_limit_hit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns table (allowed boolean, remaining integer, retry_after integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_row public.rate_limits;
begin
  insert into public.rate_limits as r (key, hits, reset_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    hits = case when r.reset_at <= v_now then 1 else least(r.hits, p_max) + 1 end,
    reset_at = case when r.reset_at <= v_now then excluded.reset_at else r.reset_at end
  returning r.* into v_row;

  -- Now and then, drop counters that have run out
  if random() < 0.01 then
    delete from public.rate_limits
    where key in (
      select old.key from public.rate_limits old
      where old.reset_at < v_now - interval '1 hour'
      limit 1000
      for update skip locked
    );
  end if;

  return query select
    v_row.hits <= p_max,
    greatest(0, p_max - v_row.hits),
    greatest(1, ceil(extract(epoch from v_row.reset_at - v_now)))::integer;
end;
$$;

-- One admin login try, counted before the password is checked, so that parallel guesses cannot slip
-- through. After p_free_tries failures:
-- - the address must wait 2, 4, 8, ... seconds between tries, up to p_max_wait_seconds;
-- - the bot check is needed, also when the failures on this account came from other addresses.
-- Nothing here blocks the account itself, so a stranger cannot lock the owner out.
-- A successful login deletes both counters. Same rules in backend/lib/rate-limit.ts (local mode).
create or replace function public.admin_login_attempt(
  p_address_key text,
  p_account_key text,
  p_bot_check_passed boolean,
  p_free_tries integer,
  p_max_wait_seconds integer,
  p_window_seconds integer
)
returns table (outcome text, retry_after integer, bot_check_next boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_address_hits integer;
  v_account_hits integer;
  v_blocked_until timestamptz;
  v_wait integer := 0;
begin
  insert into public.rate_limits (key)
  select k from unnest(array[p_address_key, p_account_key]) as k order by k
  on conflict (key) do nothing;
  -- Always in the same order, so two logins cannot wait for each other
  perform 1 from public.rate_limits r
  where r.key in (p_address_key, p_account_key) order by r.key for update;

  v_now := clock_timestamp();
  select case when r.reset_at > v_now then r.hits else 0 end, r.blocked_until
    into v_address_hits, v_blocked_until
    from public.rate_limits r where r.key = p_address_key;
  select case when r.reset_at > v_now then r.hits else 0 end
    into v_account_hits
    from public.rate_limits r where r.key = p_account_key;

  if v_blocked_until > v_now then
    return query select
      'wait'::text,
      greatest(1, ceil(extract(epoch from v_blocked_until - v_now)))::integer,
      true;
    return;
  end if;

  if greatest(v_address_hits, v_account_hits) >= p_free_tries and not p_bot_check_passed then
    return query select 'bot_check'::text, 0, true;
    return;
  end if;

  v_address_hits := least(v_address_hits, 1000) + 1;
  v_account_hits := least(v_account_hits, 1000) + 1;
  if v_address_hits >= p_free_tries then
    v_wait := least(p_max_wait_seconds, power(2, least(v_address_hits - p_free_tries + 1, 20)));
  end if;

  update public.rate_limits r set
    hits = v_address_hits,
    reset_at = v_now + make_interval(secs => p_window_seconds),
    blocked_until = v_now + make_interval(secs => v_wait)
  where r.key = p_address_key;
  update public.rate_limits r set
    hits = v_account_hits,
    reset_at = v_now + make_interval(secs => p_window_seconds)
  where r.key = p_account_key;

  return query select 'try'::text, v_wait, greatest(v_address_hits, v_account_hits) >= p_free_tries;
end;
$$;

revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
revoke all on function public.admin_login_attempt(text, text, boolean, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_login_attempt(text, text, boolean, integer, integer, integer)
  to service_role;
