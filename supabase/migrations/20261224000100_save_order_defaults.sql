-- Optional save_order parameters get defaults so API callers can omit them (PostgREST drops
-- undefined arguments). Body unchanged apart from validating that a type is given.

create or replace function public.save_order(
  p_restaurant_id uuid,
  p_order_id uuid default null,
  p_client_request_id uuid default null,
  p_type public.order_type default null,
  p_table_id uuid default null,
  p_guests integer default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_delivery_address text default null,
  p_notes text default null,
  p_lines jsonb default '[]'::jsonb,
  p_action text default 'save'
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
    if p_type is null then
      raise exception 'type_required' using errcode = '22023';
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

