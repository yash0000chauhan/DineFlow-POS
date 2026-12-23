-- Kitchen staff must not read order money through the API. RLS limits rows, not columns, so the
-- table-wide SELECT grant is replaced by column grants without the amount columns
-- (order_items.unit_price, orders.subtotal). Roles with orders:amounts (owner, manager, cashier,
-- waiter) read amounts through the functions below, which check the role per restaurant.
-- Invoices and payments were already limited to owner, manager and cashier by RLS.

revoke select on public.order_items from authenticated;
grant select (
  id, restaurant_id, order_id, menu_item_id, item_name, quantity, notes, kitchen_status,
  kot_number, sent_at, ready_at, served_at, created_by, created_at, updated_at
) on public.order_items to authenticated;

revoke select on public.orders from authenticated;
grant select (
  id, restaurant_id, order_number, type, status, table_id, customer_id, guests, notes,
  cancel_reason, created_by, closed_at, created_at, updated_at, held_at, client_request_id,
  customer_name, customer_phone, delivery_address
) on public.orders to authenticated;

create function public.order_line_prices(p_order_ids uuid[])
returns table (order_item_id uuid, order_id uuid, unit_price bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if cardinality(p_order_ids) > 500 then
    raise exception 'too_many_orders' using errcode = '22023';
  end if;
  return query
    select oi.id, oi.order_id, oi.unit_price
    from public.order_items oi
    where oi.order_id = any (p_order_ids)
      and private.has_role(oi.restaurant_id,
        array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]);
end;
$$;

create function public.order_subtotals(p_order_ids uuid[])
returns table (order_id uuid, subtotal bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if cardinality(p_order_ids) > 500 then
    raise exception 'too_many_orders' using errcode = '22023';
  end if;
  return query
    select o.id, o.subtotal
    from public.orders o
    where o.id = any (p_order_ids)
      and private.has_role(o.restaurant_id,
        array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]);
end;
$$;

revoke all on function public.order_line_prices(uuid[]) from public, anon;
revoke all on function public.order_subtotals(uuid[]) from public, anon;
grant execute on function public.order_line_prices(uuid[]) to authenticated;
grant execute on function public.order_subtotals(uuid[]) to authenticated;

-- dashboard_metrics reads line prices for finance roles only (it already checks membership and
-- returns null amounts to other roles); it now runs with the owner's rights so the column grants
-- above do not apply to it.
alter function public.dashboard_metrics(uuid, text) security definer;
