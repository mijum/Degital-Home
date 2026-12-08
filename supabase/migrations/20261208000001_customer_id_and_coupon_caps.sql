-- Additive Migration: Order customer_id ownership, Coupon usage caps & Atomic Order+Coupon RPC
-- Preserves 20261204000001_initial_schema.sql untouched and upgrades existing databases idempotently.

-- 1. Strict customer ownership column on public.orders
alter table public.orders
  add column if not exists customer_id text;

create index if not exists idx_orders_customer_id
  on public.orders (customer_id);

-- 2. Coupon usage cap & counter columns on public.coupons
alter table public.coupons
  add column if not exists max_uses integer check (max_uses is null or max_uses > 0);

alter table public.coupons
  add column if not exists used_count integer not null default 0 check (used_count >= 0);

-- 3. Single-transaction atomic Order creation + Coupon redemption RPC (service_role only)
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
