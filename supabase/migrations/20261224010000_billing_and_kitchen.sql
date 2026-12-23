-- Phase 4: atomic, idempotent bill settlement (invoice + payments) and kitchen display transitions.
--
-- Calculation order (mirrors calculateBill in src/lib/money.ts; all amounts in paise):
--   subtotal       = sum(quantity * unit_price) of non-cancelled lines (price snapshots)
--   discount       = round(subtotal * bps / 10000) for percent, or the flat amount (<= subtotal)
--   service_charge = round((subtotal - discount) * service_charge_bps / 10000)
--   tax            = round((subtotal - discount + service_charge) * tax_rate_bps / 10000)
--   total          = subtotal - discount + service_charge + tax
-- round() is half-up; every value is non-negative so it matches Math.round in TypeScript.

-- ---------------------------------------------------------------------------
-- Invoices: idempotency key and immutability
-- ---------------------------------------------------------------------------
alter table public.invoices add column client_request_id uuid;
alter table public.invoices
  add constraint invoices_client_request_unique unique (restaurant_id, client_request_id);

create function private.guard_invoice_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'invoice_immutable' using errcode = 'P0001';
  end if;
  if (new.restaurant_id, new.order_id, new.invoice_number, new.sequence, new.subtotal, new.discount,
      new.service_charge, new.tax, new.total, new.tax_rate_bps, new.service_charge_bps, new.snapshot,
      new.issued_by, new.issued_at, new.client_request_id)
     is distinct from
     (old.restaurant_id, old.order_id, old.invoice_number, old.sequence, old.subtotal, old.discount,
      old.service_charge, old.tax, old.total, old.tax_rate_bps, old.service_charge_bps, old.snapshot,
      old.issued_by, old.issued_at, old.client_request_id) then
    raise exception 'invoice_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger invoices_immutable
  before update or delete on public.invoices
  for each row execute function private.guard_invoice_immutability();

create function private.guard_payment_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'payment_immutable' using errcode = 'P0001';
end;
$$;

create trigger payments_immutable
  before update or delete on public.payments
  for each row execute function private.guard_payment_immutability();

revoke all on function private.guard_invoice_immutability() from public, anon, authenticated;
revoke all on function private.guard_payment_immutability() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- settle_order: price the order, issue the invoice, record payments, close the order and free the
-- table, all in one transaction. Retrying with the same request id returns the same invoice.
--   p_discount: null | {"type":"percent","bps":int 0..10000} | {"type":"flat","amount":int paise}
--   p_payments: [{"method":"cash"|"upi"|"card","amount":int,"tendered":int?,"reference":text?}]
-- ---------------------------------------------------------------------------
create function public.settle_order(
  p_order_id uuid,
  p_client_request_id uuid,
  p_discount jsonb default null,
  p_discount_reason text default null,
  p_payments jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_rest public.restaurants%rowtype;
  v_existing public.invoices%rowtype;
  v_reason text := nullif(btrim(p_discount_reason), '');
  v_line_count integer;
  v_subtotal bigint;
  v_discount bigint := 0;
  v_discount_json jsonb;
  v_discounted bigint;
  v_service bigint;
  v_taxable bigint;
  v_tax bigint;
  v_total bigint;
  v_seq bigint;
  v_invoice_id uuid;
  v_invoice_number text;
  v_lines jsonb;
  v_payment jsonb;
  v_method text;
  v_amount numeric;
  v_tendered numeric;
  v_reference text;
  v_paid bigint := 0;
  v_change bigint := 0;
  v_methods text[] := '{}';
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_client_request_id is null then
    raise exception 'missing_request_id' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not private.is_member(v_order.restaurant_id) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if not private.has_role(v_order.restaurant_id, array['owner', 'manager', 'cashier']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_existing from public.invoices
  where restaurant_id = v_order.restaurant_id and client_request_id = p_client_request_id;
  if found then
    if v_existing.order_id <> v_order.id then
      raise exception 'request_reused' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'invoice_id', v_existing.id, 'invoice_number', v_existing.invoice_number,
      'order_id', v_existing.order_id, 'total', v_existing.total,
      'change', coalesce((select sum(p.tendered - p.amount) from public.payments p
                          where p.invoice_id = v_existing.id and p.method = 'cash'), 0),
      'duplicate', true);
  end if;

  if v_order.status = 'paid' then
    raise exception 'order_settled' using errcode = 'P0001';
  elsif v_order.status = 'cancelled' then
    raise exception 'order_cancelled' using errcode = 'P0001';
  elsif v_order.status <> 'open' then
    raise exception 'order_finalized' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.order_items
    where order_id = v_order.id and sent_at is null and kitchen_status = 'pending'
  ) then
    raise exception 'unsent_items' using errcode = 'P0001';
  end if;

  select count(*), coalesce(sum(oi.quantity * oi.unit_price), 0),
         coalesce(jsonb_agg(jsonb_build_object(
           'name', oi.item_name, 'unit_price', oi.unit_price, 'quantity', oi.quantity,
           'line_total', oi.quantity * oi.unit_price, 'notes', oi.notes
         ) order by oi.created_at, oi.id), '[]'::jsonb)
  into v_line_count, v_subtotal, v_lines
  from public.order_items oi
  where oi.order_id = v_order.id and oi.kitchen_status <> 'cancelled';
  if v_line_count = 0 then
    raise exception 'empty_order' using errcode = 'P0001';
  end if;

  -- Discount
  if p_discount is not null and jsonb_typeof(p_discount) <> 'null' then
    if jsonb_typeof(p_discount) <> 'object' then
      raise exception 'invalid_discount' using errcode = '22023';
    end if;
    if p_discount->>'type' = 'percent' then
      if jsonb_typeof(p_discount->'bps') is distinct from 'number'
         or (p_discount->>'bps')::numeric <> trunc((p_discount->>'bps')::numeric)
         or (p_discount->>'bps')::numeric not between 0 and 10000 then
        raise exception 'invalid_discount' using errcode = '22023';
      end if;
      v_discount := round(v_subtotal * (p_discount->>'bps')::numeric / 10000);
      v_discount_json := jsonb_build_object('type', 'percent', 'bps', (p_discount->>'bps')::integer);
    elsif p_discount->>'type' = 'flat' then
      if jsonb_typeof(p_discount->'amount') is distinct from 'number'
         or (p_discount->>'amount')::numeric <> trunc((p_discount->>'amount')::numeric)
         or (p_discount->>'amount')::numeric < 0 then
        raise exception 'invalid_discount' using errcode = '22023';
      end if;
      if (p_discount->>'amount')::numeric > v_subtotal then
        raise exception 'discount_exceeds_subtotal' using errcode = '22023';
      end if;
      v_discount := (p_discount->>'amount')::bigint;
      v_discount_json := jsonb_build_object('type', 'flat', 'amount', v_discount);
    else
      raise exception 'invalid_discount' using errcode = '22023';
    end if;
  end if;
  if v_discount > 0 then
    if v_reason is null or char_length(v_reason) < 3 or char_length(v_reason) > 120 then
      raise exception 'discount_reason_required' using errcode = '22023';
    end if;
    v_discount_json := v_discount_json || jsonb_build_object('reason', v_reason);
  else
    v_discount_json := null;
  end if;

  select * into v_rest from public.restaurants where id = v_order.restaurant_id;
  v_discounted := v_subtotal - v_discount;
  v_service := round(v_discounted * v_rest.service_charge_bps::numeric / 10000);
  v_taxable := v_discounted + v_service;
  v_tax := round(v_taxable * v_rest.tax_rate_bps::numeric / 10000);
  v_total := v_taxable + v_tax;

  -- Invoice (gapless number under the counter row lock)
  v_seq := private.next_counter(v_order.restaurant_id, 'invoice');
  if v_seq is null then
    raise exception 'counter_missing' using errcode = 'P0001';
  end if;
  v_invoice_number := v_rest.invoice_prefix || '-' || lpad(v_seq::text, 6, '0');

  insert into public.invoices (
    restaurant_id, order_id, invoice_number, sequence, subtotal, discount, service_charge, tax, total,
    tax_rate_bps, service_charge_bps, status, snapshot, issued_by, client_request_id
  ) values (
    v_order.restaurant_id, v_order.id, v_invoice_number, v_seq, v_subtotal, v_discount, v_service, v_tax,
    v_total, v_rest.tax_rate_bps, v_rest.service_charge_bps, 'issued',
    jsonb_build_object(
      'restaurant', jsonb_build_object(
        'name', v_rest.name, 'legal_name', v_rest.legal_name, 'gstin', v_rest.gstin,
        'address', v_rest.address, 'phone', v_rest.phone, 'email', v_rest.email,
        'receipt_footer', v_rest.receipt_footer, 'currency', v_rest.currency, 'timezone', v_rest.timezone),
      'order', jsonb_build_object(
        'number', v_order.order_number, 'type', v_order.type,
        'table', (select t.label from public.dining_tables t where t.id = v_order.table_id),
        'guests', v_order.guests, 'opened_at', v_order.created_at,
        'customer_name', v_order.customer_name, 'customer_phone', v_order.customer_phone,
        'delivery_address', v_order.delivery_address,
        'staff', (select p.full_name from public.profiles p where p.id = v_order.created_by)),
      'cashier', (select p.full_name from public.profiles p where p.id = v_uid),
      'lines', v_lines,
      'discount', v_discount_json,
      'tax_rate_bps', v_rest.tax_rate_bps,
      'service_charge_bps', v_rest.service_charge_bps
    ),
    v_uid, p_client_request_id
  ) returning id into v_invoice_id;

  -- Payments. Validated row by row after the invoice insert: any failure rolls everything back,
  -- including the invoice number.
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_payments);
  if v_total = 0 and v_count > 0 then
    raise exception 'payment_mismatch' using errcode = '22023';
  end if;
  if v_total > 0 and v_count = 0 then
    raise exception 'payment_required' using errcode = '22023';
  end if;
  if v_count > 3 then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;

  for v_payment in select value from jsonb_array_elements(p_payments)
  loop
    if jsonb_typeof(v_payment) <> 'object' then
      raise exception 'invalid_payment' using errcode = '22023';
    end if;
    v_method := v_payment->>'method';
    if v_method is null or v_method not in ('cash', 'upi', 'card') then
      raise exception 'invalid_payment_method' using errcode = '22023';
    end if;
    if v_method = any (v_methods) then
      raise exception 'duplicate_payment_method' using errcode = '22023';
    end if;
    v_methods := v_methods || v_method;

    if jsonb_typeof(v_payment->'amount') is distinct from 'number' then
      raise exception 'invalid_payment_amount' using errcode = '22023';
    end if;
    v_amount := (v_payment->>'amount')::numeric;
    if v_amount <> trunc(v_amount) or v_amount <= 0 or v_amount > 100000000000 then
      raise exception 'invalid_payment_amount' using errcode = '22023';
    end if;

    v_tendered := null;
    v_reference := null;
    if v_method = 'cash' then
      if v_payment ? 'tendered' and jsonb_typeof(v_payment->'tendered') <> 'null' then
        if jsonb_typeof(v_payment->'tendered') <> 'number' then
          raise exception 'invalid_payment_amount' using errcode = '22023';
        end if;
        v_tendered := (v_payment->>'tendered')::numeric;
        if v_tendered <> trunc(v_tendered) or v_tendered > 100000000000 then
          raise exception 'invalid_payment_amount' using errcode = '22023';
        end if;
        if v_tendered < v_amount then
          raise exception 'insufficient_cash' using errcode = '22023';
        end if;
      else
        v_tendered := v_amount;
      end if;
      v_change := v_change + (v_tendered - v_amount)::bigint;
    else
      v_reference := nullif(btrim(v_payment->>'reference'), '');
      if v_reference is not null and (char_length(v_reference) > 40 or v_reference ~ '[0-9]{13,}') then
        raise exception 'invalid_reference' using errcode = '22023';
      end if;
    end if;

    insert into public.payments (restaurant_id, invoice_id, method, amount, tendered, reference, received_by)
    values (v_order.restaurant_id, v_invoice_id, v_method::public.payment_method, v_amount::bigint,
            v_tendered::bigint, v_reference, v_uid);
    v_paid := v_paid + v_amount::bigint;
  end loop;

  if v_paid <> v_total then
    raise exception 'payment_mismatch' using errcode = '22023';
  end if;

  update public.orders
  set status = 'paid', closed_at = now(), held_at = null, subtotal = v_subtotal
  where id = v_order.id;

  if v_order.table_id is not null then
    update public.dining_tables set status = 'available' where id = v_order.table_id;
  end if;

  perform private.audit(
    v_order.restaurant_id, 'invoices.issue', 'invoices', v_invoice_id,
    jsonb_build_object('invoice_number', v_invoice_number, 'order_number', v_order.order_number,
      'subtotal', v_subtotal, 'discount', v_discount, 'discount_detail', v_discount_json,
      'service_charge', v_service, 'tax', v_tax, 'total', v_total, 'methods', to_jsonb(v_methods))
  );

  return jsonb_build_object(
    'invoice_id', v_invoice_id, 'invoice_number', v_invoice_number, 'order_id', v_order.id,
    'total', v_total, 'change', v_change, 'duplicate', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- set_ticket_status: kitchen display moves one KOT forward: pending -> preparing -> ready -> served.
-- Payment status is independent: tickets of paid orders still move through the kitchen.
-- ---------------------------------------------------------------------------
create function public.set_ticket_status(
  p_order_id uuid,
  p_kot_number bigint,
  p_status public.kitchen_status
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_from public.kitchen_status;
  v_updated integer;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not private.is_member(v_order.restaurant_id) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if not private.has_role(v_order.restaurant_id, array['owner', 'manager', 'kitchen']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'order_cancelled' using errcode = 'P0001';
  end if;

  v_from := case p_status
    when 'preparing' then 'pending'::public.kitchen_status
    when 'ready' then 'preparing'::public.kitchen_status
    when 'served' then 'ready'::public.kitchen_status
  end;
  if v_from is null or p_kot_number is null then
    raise exception 'invalid_transition' using errcode = '22023';
  end if;

  update public.order_items
  set kitchen_status = p_status,
      ready_at = case when p_status = 'ready' then now() else ready_at end,
      served_at = case when p_status = 'served' then now() else served_at end
  where order_id = v_order.id and kot_number = p_kot_number and sent_at is not null
    and kitchen_status = v_from;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  return jsonb_build_object('order_id', v_order.id, 'kot_number', p_kot_number, 'status', p_status,
    'updated', v_updated);
end;
$$;

revoke all on function public.settle_order(uuid, uuid, jsonb, text, jsonb) from public, anon;
revoke all on function public.set_ticket_status(uuid, bigint, public.kitchen_status) from public, anon;
grant execute on function public.settle_order(uuid, uuid, jsonb, text, jsonb) to authenticated;
grant execute on function public.set_ticket_status(uuid, bigint, public.kitchen_status) to authenticated;
