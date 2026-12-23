-- Phase 3: POS order workflow, table state and kitchen tickets.
--
-- Business rules enforced here (the application mirrors them for UX only):
--   * Clients never write orders, order_items or table status directly; every change goes
--     through the SECURITY DEFINER functions below, which re-check membership and role.
--   * Prices come from menu_items at the moment a line is saved (snapshot); client prices are
--     never accepted.
--   * A table has at most one active (open/billed) order: unique partial index.
--   * Unsent lines (not yet on a kitchen ticket) can be changed freely by order takers.
--     Sent lines are immutable; owners/managers may cancel a sent line with a reason.
--   * Sending to the kitchen only tickets unsent lines, so retries never duplicate tickets.
--   * Orders are finalised once billed/paid/cancelled and can no longer be edited.
-- Errors are raised with stable machine-readable messages (e.g. 'order_finalized') that the
-- application maps to user-facing text.

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
alter table public.orders
  add column held_at timestamptz,
  add column client_request_id uuid,
  add column subtotal bigint not null default 0 check (subtotal >= 0),
  add column customer_name text check (char_length(customer_name) <= 120),
  add column customer_phone text check (char_length(customer_phone) <= 20),
  add column delivery_address text check (char_length(delivery_address) <= 500),
  add constraint orders_client_request_unique unique (restaurant_id, client_request_id),
  add constraint orders_dine_in_needs_table check (type <> 'dine_in' or table_id is not null);

-- Orders taken through the POS (which always carry a client_request_id) must have delivery
-- details; imported history from before customer capture has no request id.
alter table public.orders
  add constraint orders_delivery_details check (
    type <> 'delivery'
    or client_request_id is null
    or (customer_name is not null and customer_phone is not null and delivery_address is not null)
  );

update public.orders o
set subtotal = coalesce((
  select sum(oi.quantity * oi.unit_price) from public.order_items oi
  where oi.order_id = o.id and oi.kitchen_status <> 'cancelled'
), 0);

create unique index orders_one_active_per_table
  on public.orders (table_id)
  where table_id is not null and status in ('open', 'billed');

create index orders_restaurant_held_idx on public.orders (restaurant_id) where held_at is not null;

-- Table status is derived from orders; there is no reservation module, so reset manual states.
update public.dining_tables t
set status = case
  when exists (
    select 1 from public.orders o where o.table_id = t.id and o.status in ('open', 'billed')
  ) then 'occupied'::public.table_status
  else 'available'::public.table_status
end;

revoke update on public.dining_tables from authenticated;
grant update (label, area, capacity, sort_order, is_active) on public.dining_tables to authenticated;

create function private.guard_table_deactivation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_active and not new.is_active and exists (
    select 1 from public.orders o where o.table_id = new.id and o.status in ('open', 'billed')
  ) then
    raise exception 'table_occupied' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_table_deactivation() from public, anon, authenticated;

create trigger dining_tables_guard_deactivation
before update of is_active on public.dining_tables
for each row execute function private.guard_table_deactivation();

create trigger dining_tables_audit
after insert or update on public.dining_tables
for each row execute function private.audit_change();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.next_counter(p_restaurant_id uuid, p_kind public.counter_kind)
returns bigint
language sql
security definer
set search_path = ''
as $$
  update public.counters
  set last_value = last_value + 1
  where restaurant_id = p_restaurant_id and kind = p_kind
  returning last_value;
$$;

create function private.recalculate_order_subtotal(p_order_id uuid)
returns bigint
language sql
security definer
set search_path = ''
as $$
  update public.orders o
  set subtotal = coalesce((
    select sum(oi.quantity * oi.unit_price) from public.order_items oi
    where oi.order_id = o.id and oi.kitchen_status <> 'cancelled'
  ), 0)
  where o.id = p_order_id
  returning o.subtotal;
$$;

-- Tickets all unsent lines of an order under one new KOT number. Returns null when there was
-- nothing to send, which makes repeated calls harmless.
create function private.send_unsent_lines(p_order_id uuid, p_restaurant_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kot bigint;
begin
  if not exists (
    select 1 from public.order_items
    where order_id = p_order_id and sent_at is null and kitchen_status = 'pending'
  ) then
    return null;
  end if;

  v_kot := private.next_counter(p_restaurant_id, 'kot');
  update public.order_items
  set kot_number = v_kot, sent_at = now()
  where order_id = p_order_id and sent_at is null and kitchen_status = 'pending';
  return v_kot;
end;
$$;

create function private.audit(
  p_restaurant_id uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_restaurant_id, (select auth.uid()), p_action, p_entity_type, p_entity_id, p_metadata);
$$;

revoke all on function private.next_counter(uuid, public.counter_kind) from public, anon, authenticated;
revoke all on function private.recalculate_order_subtotal(uuid) from public, anon, authenticated;
revoke all on function private.send_unsent_lines(uuid, uuid) from public, anon, authenticated;
revoke all on function private.audit(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- save_order: create or update an open order atomically.
--   p_lines replaces the order's UNSENT lines: [{"menu_item_id": uuid, "quantity": int, "notes": text}]
--   p_action: 'save' (keep open), 'hold' (park the order), 'send' (save and ticket to kitchen)
-- ---------------------------------------------------------------------------
create function public.save_order(
  p_restaurant_id uuid,
  p_order_id uuid,
  p_client_request_id uuid,
  p_type public.order_type,
  p_table_id uuid,
  p_guests integer,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_notes text,
  p_lines jsonb,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_table public.dining_tables%rowtype;
  v_line jsonb;
  v_qty_raw numeric;
  v_qty integer;
  v_note text;
  v_item record;
  v_kot bigint;
  v_subtotal bigint;
  v_active_lines integer;
  v_name text := nullif(btrim(p_customer_name), '');
  v_phone text := nullif(btrim(p_customer_phone), '');
  v_address text := nullif(btrim(p_delivery_address), '');
  v_customer_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_action not in ('save', 'hold', 'send') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 100 then
    raise exception 'invalid_lines' using errcode = '22023';
  end if;

  -- Existing order: lock it and use its restaurant; never trust the client's restaurant id.
  if p_order_id is not null then
    select * into v_order from public.orders where id = p_order_id for update;
    if not found or not private.is_member(v_order.restaurant_id) then
      raise exception 'order_not_found' using errcode = 'P0002';
    end if;
    p_restaurant_id := v_order.restaurant_id;
  end if;

  if not private.has_role(p_restaurant_id, array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_order_id is null then
    -- Idempotent creation: a retried request returns the order it already created.
    if p_client_request_id is null then
      raise exception 'missing_request_id' using errcode = '22023';
    end if;
    select * into v_order from public.orders
    where restaurant_id = p_restaurant_id and client_request_id = p_client_request_id;
    if found then
      return jsonb_build_object(
        'order_id', v_order.id, 'order_number', v_order.order_number, 'kot_number', null,
        'subtotal', v_order.subtotal, 'duplicate', true
      );
    end if;

    if p_type = 'dine_in' then
      if p_table_id is null then
        raise exception 'table_required' using errcode = '22023';
      end if;
      select * into v_table from public.dining_tables
      where id = p_table_id and restaurant_id = p_restaurant_id
      for update;
      if not found or not v_table.is_active then
        raise exception 'table_unavailable' using errcode = 'P0001';
      end if;
      if exists (select 1 from public.orders where table_id = p_table_id and status in ('open', 'billed')) then
        raise exception 'table_occupied' using errcode = 'P0001';
      end if;
    elsif p_table_id is not null then
      raise exception 'table_not_allowed' using errcode = '22023';
    end if;

    if p_type = 'delivery' and (v_name is null or v_phone is null or v_address is null) then
      raise exception 'customer_required' using errcode = '22023';
    end if;
    if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{6,20}$' then
      raise exception 'invalid_phone' using errcode = '22023';
    end if;
    if p_guests is not null and (p_guests < 1 or p_guests > 100) then
      raise exception 'invalid_guests' using errcode = '22023';
    end if;

    if v_phone is not null then
      insert into public.customers (restaurant_id, name, phone)
      values (p_restaurant_id, coalesce(v_name, 'Guest'), v_phone)
      on conflict (restaurant_id, phone) do update set updated_at = now()
      returning id into v_customer_id;
    end if;

    insert into public.orders (
      restaurant_id, order_number, type, status, table_id, customer_id, guests, notes,
      created_by, client_request_id, customer_name, customer_phone, delivery_address
    ) values (
      p_restaurant_id, private.next_counter(p_restaurant_id, 'order'), p_type, 'open',
      p_table_id, v_customer_id, case when p_type = 'dine_in' then p_guests end,
      left(nullif(btrim(p_notes), ''), 500), v_uid, p_client_request_id, v_name, v_phone,
      case when p_type = 'delivery' then v_address end
    )
    returning * into v_order;

    if p_type = 'dine_in' then
      update public.dining_tables set status = 'occupied' where id = p_table_id;
    end if;
  else
    if v_order.status <> 'open' then
      raise exception 'order_finalized' using errcode = 'P0001';
    end if;
    update public.orders
    set notes = left(nullif(btrim(p_notes), ''), 500),
        guests = case when type = 'dine_in' then coalesce(p_guests, guests) end
    where id = v_order.id;
  end if;

  -- Replace the unsent lines with the submitted ones, pricing each from the database.
  delete from public.order_items
  where order_id = v_order.id and sent_at is null and kitchen_status = 'pending';

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line) is distinct from 'object'
      or jsonb_typeof(v_line -> 'quantity') is distinct from 'number' then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_qty_raw := (v_line ->> 'quantity')::numeric;
    if v_qty_raw <> trunc(v_qty_raw) or v_qty_raw < 1 or v_qty_raw > 99 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_qty := v_qty_raw::integer;
    v_note := nullif(btrim(v_line ->> 'notes'), '');
    if char_length(v_note) > 200 then
      raise exception 'invalid_notes' using errcode = '22023';
    end if;

    select mi.id, mi.name, mi.price into v_item
    from public.menu_items mi
    join public.menu_categories mc on mc.id = mi.category_id
    where mi.id = (v_line ->> 'menu_item_id')::uuid
      and mi.restaurant_id = v_order.restaurant_id
      and mi.is_available and mi.archived_at is null and mc.is_active;
    if not found then
      raise exception 'item_unavailable' using errcode = 'P0001', detail = v_line ->> 'menu_item_id';
    end if;

    insert into public.order_items (
      restaurant_id, order_id, menu_item_id, item_name, unit_price, quantity, notes, created_by
    ) values (
      v_order.restaurant_id, v_order.id, v_item.id, v_item.name, v_item.price, v_qty, v_note, v_uid
    );
  end loop;

  select count(*) into v_active_lines
  from public.order_items where order_id = v_order.id and kitchen_status <> 'cancelled';
  if v_active_lines = 0 then
    raise exception 'empty_order' using errcode = '22023';
  end if;

  v_subtotal := private.recalculate_order_subtotal(v_order.id);

  if p_action = 'send' then
    v_kot := private.send_unsent_lines(v_order.id, v_order.restaurant_id);
  end if;

  update public.orders
  set held_at = case when p_action = 'hold' then now() else null end
  where id = v_order.id;

  return jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number, 'kot_number', v_kot,
    'subtotal', v_subtotal, 'duplicate', false
  );
exception
  when unique_violation then
    -- Two terminals opening the same table at once: the partial unique index decides.
    if sqlerrm like '%orders_one_active_per_table%' then
      raise exception 'table_occupied' using errcode = 'P0001';
    end if;
    raise;
  when invalid_text_representation then
    raise exception 'invalid_lines' using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------------
-- send_order_to_kitchen: ticket unsent lines; a no-op when everything was already sent.
-- ---------------------------------------------------------------------------
create function public.send_order_to_kitchen(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_kot bigint;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not private.is_member(v_order.restaurant_id) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if not private.has_role(v_order.restaurant_id, array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_order.status <> 'open' then
    raise exception 'order_finalized' using errcode = 'P0001';
  end if;

  v_kot := private.send_unsent_lines(v_order.id, v_order.restaurant_id);
  update public.orders set held_at = null where id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'kot_number', v_kot);
end;
$$;

-- ---------------------------------------------------------------------------
-- cancel_order: cancel an open order with a reason. Orders with food already sent to the
-- kitchen can only be cancelled by an owner or manager.
-- ---------------------------------------------------------------------------
create function public.cancel_order(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
  v_has_sent boolean;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not private.is_member(v_order.restaurant_id) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if not private.has_role(v_order.restaurant_id, array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_order.status <> 'open' then
    raise exception 'order_finalized' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) < 3 or char_length(v_reason) > 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select exists (
    select 1 from public.order_items
    where order_id = v_order.id and sent_at is not null and kitchen_status <> 'cancelled'
  ) into v_has_sent;
  if v_has_sent and not private.has_role(v_order.restaurant_id, array['owner', 'manager']::public.member_role[]) then
    raise exception 'manager_required' using errcode = '42501';
  end if;

  update public.order_items
  set kitchen_status = 'cancelled'
  where order_id = v_order.id and kitchen_status in ('pending', 'preparing', 'ready');

  update public.orders
  set status = 'cancelled', cancel_reason = v_reason, closed_at = now(), held_at = null
  where id = v_order.id;

  if v_order.table_id is not null then
    update public.dining_tables set status = 'available' where id = v_order.table_id;
  end if;

  perform private.audit(
    v_order.restaurant_id, 'orders.cancel', 'orders', v_order.id,
    jsonb_build_object('order_number', v_order.order_number, 'reason', v_reason, 'subtotal', v_order.subtotal,
      'had_sent_items', v_has_sent)
  );

  return jsonb_build_object('order_id', v_order.id, 'status', 'cancelled');
end;
$$;

-- ---------------------------------------------------------------------------
-- cancel_order_item: owners/managers void a line already sent to the kitchen.
-- ---------------------------------------------------------------------------
create function public.cancel_order_item(p_item_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.order_items%rowtype;
  v_order public.orders%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
  v_subtotal bigint;
begin
  select * into v_item from public.order_items where id = p_item_id for update;
  if not found or not private.is_member(v_item.restaurant_id) then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;
  if not private.has_role(v_item.restaurant_id, array['owner', 'manager']::public.member_role[]) then
    raise exception 'manager_required' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = v_item.order_id for update;
  if v_order.status <> 'open' then
    raise exception 'order_finalized' using errcode = 'P0001';
  end if;
  if v_item.kitchen_status = 'cancelled' then
    raise exception 'item_already_cancelled' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) < 3 or char_length(v_reason) > 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if (select count(*) from public.order_items where order_id = v_order.id and kitchen_status <> 'cancelled') = 1 then
    raise exception 'last_item' using errcode = 'P0001';
  end if;

  update public.order_items set kitchen_status = 'cancelled' where id = v_item.id;
  v_subtotal := private.recalculate_order_subtotal(v_order.id);

  perform private.audit(
    v_order.restaurant_id, 'order_items.cancel', 'order_items', v_item.id,
    jsonb_build_object('order_number', v_order.order_number, 'item', v_item.item_name,
      'quantity', v_item.quantity, 'unit_price', v_item.unit_price, 'reason', v_reason,
      'was_sent', v_item.sent_at is not null)
  );

  return jsonb_build_object('order_id', v_order.id, 'subtotal', v_subtotal);
end;
$$;

revoke all on function public.save_order(uuid, uuid, uuid, public.order_type, uuid, integer, text, text, text, text, jsonb, text) from public, anon;
revoke all on function public.send_order_to_kitchen(uuid) from public, anon;
revoke all on function public.cancel_order(uuid, text) from public, anon;
revoke all on function public.cancel_order_item(uuid, text) from public, anon;
grant execute on function public.save_order(uuid, uuid, uuid, public.order_type, uuid, integer, text, text, text, text, jsonb, text) to authenticated;
grant execute on function public.send_order_to_kitchen(uuid) to authenticated;
grant execute on function public.cancel_order(uuid, text) to authenticated;
grant execute on function public.cancel_order_item(uuid, text) to authenticated;
