-- Security audit of 2026-12-22.
-- 1. Orders can only be written by the server.
-- 2. A coupon works once per customer (orders remember the coupon they used).
-- 3. The append-only audit log no longer copies customers' personal details from orders.

-- Orders are written by the server only (service role, via create_order_with_coupon_atomic). There is
-- no public insert policy: it would let anybody with the public key skip the price, coupon and login checks.
drop policy if exists "Public insert orders" on public.orders;
revoke insert on public.orders from anon, authenticated;

alter table public.orders add column if not exists coupon_code text;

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
  v_used_code text := null;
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
          -- One use per customer. The coupon row is locked above, so parallel orders cannot both pass.
          if p_customer_id is not null and exists (
            select 1
              from public.orders
             where customer_id = p_customer_id
               and coupon_code = v_clean_code
               and status <> 'cancelled'
          ) then
            raise exception 'COUPON_ALREADY_USED' using errcode = 'P0001';
          end if;

          update public.coupons
             set used_count = used_count + 1
           where id = v_coupon.id;
          v_final_total := greatest(1, p_subtotal_bdt - v_discount);
          v_used_code := v_clean_code;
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
    coupon_code,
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
    v_used_code,
    'pending',
    p_admin_note,
    false
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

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
  v_personal constant text[] := array[
    'customer_id', 'customer_name', 'customer_email', 'whatsapp_number', 'sender_number', 'admin_note'
  ];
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

  -- The log can never be edited, so personal details must not enter it: a customer who deletes their
  -- account would stay in it forever.
  if tg_table_name = 'orders' then
    v_before := v_before - v_personal;
    v_after := v_after - v_personal;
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
