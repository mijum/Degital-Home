-- Digital Home: login protection
-- 1. Request limits refill steadily instead of starting anew at the end of a fixed window.
-- 2. One function limits admin and customer logins: failed tries lead to short, growing waits and a bot
--    check, never to a long lockout that a stranger could cause on purpose.
-- 3. A login log, because the server logs of the host are kept for a short time only.

-- `reset_at` is the moment the whole allowance is back. Each request moves it one step further, and is
-- refused if that would take it more than one window ahead.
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
  v_step double precision := p_window_seconds::double precision / p_max;
  v_allowed boolean;
  v_used double precision;
begin
  insert into public.rate_limits as r (key, reset_at)
  values (p_key, v_now + make_interval(secs => v_step))
  on conflict (key) do update
    set reset_at = greatest(r.reset_at, v_now) + make_interval(secs => v_step)
    -- The extra millisecond makes up for rounding
    where greatest(r.reset_at, v_now) + make_interval(secs => v_step)
      <= v_now + make_interval(secs => p_window_seconds + 0.001)
  returning extract(epoch from r.reset_at - v_now) into v_used;
  v_allowed := found;

  if not v_allowed then
    select extract(epoch from r.reset_at - v_now) into v_used
      from public.rate_limits r where r.key = p_key;
    -- Deleted by a successful login in this very moment: nothing left to wait for
    v_used := coalesce(v_used, 0);
  end if;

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
    v_allowed,
    case when v_allowed
      then greatest(0, floor((p_window_seconds + 0.001 - v_used) / v_step))::integer
      else 0
    end,
    greatest(1, ceil(v_used + v_step - p_window_seconds))::integer;
end;
$$;

-- One login try, counted before the password is checked, so that parallel guesses cannot slip through.
-- After p_free_tries failures:
-- - p_address_key must wait 2, 4, 8, ... seconds between tries, up to p_max_wait_seconds;
-- - the bot check is needed, also when the failures on this account came from other addresses;
-- - the account itself waits in the same way, whoever tries, up to p_account_max_wait_seconds. With 0
--   nobody can hold the real owner up: used for the admin, and wherever the bot check is on.
-- A successful login deletes both counters. Same rules in backend/lib/rate-limit.ts (local mode).
create or replace function public.login_attempt(
  p_address_key text,
  p_account_key text,
  p_bot_check_passed boolean,
  p_free_tries integer,
  p_max_wait_seconds integer,
  p_account_max_wait_seconds integer,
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
  v_address_blocked timestamptz;
  v_account_blocked timestamptz;
  v_address_wait integer := 0;
  v_account_wait integer := 0;
begin
  insert into public.rate_limits (key)
  select k from unnest(array[p_address_key, p_account_key]) as k order by k
  on conflict (key) do nothing;
  -- Always in the same order, so two logins cannot wait for each other
  perform 1 from public.rate_limits r
  where r.key in (p_address_key, p_account_key) order by r.key for update;

  v_now := clock_timestamp();
  select case when r.reset_at > v_now then r.hits else 0 end, r.blocked_until
    into v_address_hits, v_address_blocked
    from public.rate_limits r where r.key = p_address_key;
  select case when r.reset_at > v_now then r.hits else 0 end, r.blocked_until
    into v_account_hits, v_account_blocked
    from public.rate_limits r where r.key = p_account_key;

  -- greatest() skips nulls
  if greatest(v_address_blocked, v_account_blocked) > v_now then
    return query select
      'wait'::text,
      greatest(1, ceil(extract(epoch from
        greatest(v_address_blocked, v_account_blocked) - v_now)))::integer,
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
    v_address_wait := least(p_max_wait_seconds,
      power(2, least(v_address_hits - p_free_tries + 1, 20)));
  end if;
  if v_account_hits >= p_free_tries then
    v_account_wait := least(p_account_max_wait_seconds,
      power(2, least(v_account_hits - p_free_tries + 1, 20)));
  end if;

  update public.rate_limits r set
    hits = v_address_hits,
    reset_at = v_now + make_interval(secs => p_window_seconds),
    blocked_until = v_now + make_interval(secs => v_address_wait)
  where r.key = p_address_key;
  update public.rate_limits r set
    hits = v_account_hits,
    reset_at = v_now + make_interval(secs => p_window_seconds),
    blocked_until = v_now + make_interval(secs => v_account_wait)
  where r.key = p_account_key;

  return query select
    'try'::text,
    greatest(v_address_wait, v_account_wait),
    greatest(v_address_hits, v_account_hits) >= p_free_tries;
end;
$$;

-- Replaced by login_attempt
drop function if exists public.admin_login_attempt(text, text, boolean, integer, integer, integer);

-- Who tried to get in, from where. One row per hour, action, account and address, so that a flood of
-- tries does not fill the table. Emails are shortened (na***@example.com) before they get here.
create table if not exists public.auth_events (
  hour timestamptz not null,
  role text not null check (role in ('admin', 'customer')),
  action text not null,
  account text not null default '',
  address text not null default '',
  hits integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (hour, role, action, account, address)
);
create index if not exists idx_auth_events_last_at on public.auth_events (last_at desc);
alter table public.auth_events enable row level security;
revoke all on public.auth_events from public, anon, authenticated;
grant select, insert, update, delete on public.auth_events to service_role;
grant select on public.auth_events to authenticated;

drop policy if exists "Admin read auth_events" on public.auth_events;
create policy "Admin read auth_events"
  on public.auth_events for select
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

create or replace function public.log_auth_event(
  p_role text,
  p_action text,
  p_account text,
  p_address text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  insert into public.auth_events as e (hour, role, action, account, address, first_at, last_at)
  values (
    date_trunc('hour', v_now), p_role, left(p_action, 60),
    left(coalesce(p_account, ''), 120), left(coalesce(p_address, ''), 64), v_now, v_now
  )
  on conflict (hour, role, action, account, address) do update
    set hits = e.hits + 1, last_at = excluded.last_at;

  -- Addresses are personal data: nothing is kept longer than 30 days (also promised on /privacy)
  delete from public.auth_events where hour < v_now - interval '30 days';
end;
$$;

revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
revoke all on function
  public.login_attempt(text, text, boolean, integer, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function
  public.login_attempt(text, text, boolean, integer, integer, integer, integer)
  to service_role;
revoke all on function public.log_auth_event(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.log_auth_event(text, text, text, text) to service_role;
