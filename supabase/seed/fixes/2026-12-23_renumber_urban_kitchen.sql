-- One-off data correction for The Urban Kitchen demo history generated before the seed
-- visited order times chronologically. Renumbers orders, KOTs and invoices so they increase
-- with time (GST requires sequential invoice numbering). Updates only; nothing is deleted.
-- Safe to re-run: numbering is recomputed from timestamps each time.

begin;

with ranked as (
  select id, row_number() over (order by created_at, id) as rn
  from public.orders
  where restaurant_id = 'c1000000-0000-4000-8000-000000000001'
)
update public.orders o
set order_number = r.rn + 1000000
from ranked r
where o.id = r.id;

update public.orders
set order_number = order_number - 1000000
where restaurant_id = 'c1000000-0000-4000-8000-000000000001';

update public.order_items oi
set kot_number = o.order_number
from public.orders o
where o.id = oi.order_id
  and o.restaurant_id = 'c1000000-0000-4000-8000-000000000001';

with ranked as (
  select id, row_number() over (order by issued_at, id) as rn
  from public.invoices
  where restaurant_id = 'c1000000-0000-4000-8000-000000000001'
)
update public.invoices i
set sequence = r.rn + 1000000,
    invoice_number = 'TMP-' || r.rn
from ranked r
where i.id = r.id;

update public.invoices i
set sequence = i.sequence - 1000000,
    invoice_number = 'TUK-' || lpad((i.sequence - 1000000)::text, 6, '0'),
    snapshot = jsonb_set(i.snapshot, '{order,number}', to_jsonb(o.order_number))
from public.orders o
where o.id = i.order_id
  and i.restaurant_id = 'c1000000-0000-4000-8000-000000000001';

update public.counters c
set last_value = (
  select coalesce(max(order_number), 0) from public.orders
  where restaurant_id = 'c1000000-0000-4000-8000-000000000001'
)
where c.restaurant_id = 'c1000000-0000-4000-8000-000000000001' and c.kind in ('order', 'kot');

commit;

select
  (select count(*) from (
    select order_number, lag(created_at) over (order by order_number) as prev, created_at
    from public.orders where restaurant_id = 'c1000000-0000-4000-8000-000000000001'
  ) x where prev > created_at) as orders_out_of_order,
  (select count(*) from (
    select sequence, lag(issued_at) over (order by sequence) as prev, issued_at
    from public.invoices where restaurant_id = 'c1000000-0000-4000-8000-000000000001'
  ) y where prev > issued_at) as invoices_out_of_order,
  (select max(sequence) from public.invoices where restaurant_id = 'c1000000-0000-4000-8000-000000000001') as last_invoice,
  (select last_value from public.counters where restaurant_id = 'c1000000-0000-4000-8000-000000000001' and kind = 'invoice') as invoice_counter;
