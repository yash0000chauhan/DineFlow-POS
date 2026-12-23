-- Sales report over issued invoices for a local date range (inclusive) in the restaurant's time zone.
-- Definitions (all paise):
--   gross_sales    = sum(invoice.subtotal)        item value before discount
--   discounts      = sum(invoice.discount)
--   net_sales      = gross_sales - discounts      excludes service charge and tax
--   service_charge = sum(invoice.service_charge)
--   tax            = sum(invoice.tax)
--   total_billed   = sum(invoice.total)           = net_sales + service_charge + tax
--   collected      = sum(payment.amount) of those invoices (equals total_billed; split payments are
--                    several payment rows of one invoice, so nothing is counted twice)
-- Only issued invoices count: cancelled and unpaid orders have no issued invoice.
-- Best sellers come from the invoice line snapshots, i.e. what was actually billed.
create function public.sales_report(p_restaurant_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
  v_start timestamptz;
  v_end timestamptz;
  v_hourly boolean;
  v_summary jsonb;
  v_methods jsonb;
  v_types jsonb;
  v_items jsonb;
  v_trend jsonb;
  v_ids uuid[];
begin
  if p_restaurant_id is null
     or not private.has_role(p_restaurant_id, array['owner', 'manager']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  select r.timezone into v_tz from public.restaurants r where r.id = p_restaurant_id;
  v_start := p_from::timestamp at time zone v_tz;
  v_end := (p_to + 1)::timestamp at time zone v_tz;
  v_hourly := p_from = p_to;

  select coalesce(array_agg(i.id), '{}') into v_ids
  from public.invoices i
  where i.restaurant_id = p_restaurant_id and i.status = 'issued'
    and i.issued_at >= v_start and i.issued_at < v_end;

  select jsonb_build_object(
    'invoice_count', count(*),
    'gross_sales', coalesce(sum(subtotal), 0),
    'discounts', coalesce(sum(discount), 0),
    'net_sales', coalesce(sum(subtotal - discount), 0),
    'service_charge', coalesce(sum(service_charge), 0),
    'tax', coalesce(sum(tax), 0),
    'total_billed', coalesce(sum(total), 0),
    'collected', coalesce((
      select sum(p.amount) from public.payments p where p.invoice_id = any (v_ids)
    ), 0),
    'average_bill', case when count(*) > 0 then round(sum(total)::numeric / count(*))::bigint else 0 end
  ) into v_summary
  from public.invoices where id = any (v_ids);

  select coalesce(jsonb_agg(jsonb_build_object('method', m.method, 'amount', m.amount,
           'payments', m.payments, 'invoices', m.invoices) order by m.amount desc), '[]'::jsonb)
  into v_methods
  from (
    select p.method, sum(p.amount) as amount, count(*) as payments, count(distinct p.invoice_id) as invoices
    from public.payments p
    where p.invoice_id = any (v_ids)
    group by p.method
  ) m;

  select coalesce(jsonb_agg(jsonb_build_object('type', t.type, 'invoices', t.invoices,
           'total', t.total) order by t.total desc), '[]'::jsonb)
  into v_types
  from (
    select o.type, count(*) as invoices, sum(ri.total) as total
    from public.invoices ri
    join public.orders o on o.id = ri.order_id
    where ri.id = any (v_ids)
    group by o.type
  ) t;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.quantity desc, x.revenue desc, x.name), '[]'::jsonb)
  into v_items
  from (
    select l.value ->> 'name' as name,
           sum((l.value ->> 'quantity')::integer) as quantity,
           sum((l.value ->> 'line_total')::bigint) as revenue
    from public.invoices ri, jsonb_array_elements(ri.snapshot -> 'lines') l
    where ri.id = any (v_ids)
    group by 1
    order by quantity desc, revenue desc, name
    limit 10
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
           'bucket', to_char(b.bucket, case when v_hourly then 'YYYY-MM-DD"T"HH24:00' else 'YYYY-MM-DD' end),
           'total', coalesce(s.total, 0), 'invoices', coalesce(s.invoices, 0)
         ) order by b.bucket), '[]'::jsonb)
  into v_trend
  from generate_series(
         v_start at time zone v_tz,
         (v_end at time zone v_tz) - case when v_hourly then interval '1 hour' else interval '1 day' end,
         case when v_hourly then interval '1 hour' else interval '1 day' end
       ) as b (bucket)
  left join (
    select date_trunc(case when v_hourly then 'hour' else 'day' end, ri.issued_at at time zone v_tz) as bucket,
           sum(ri.total) as total, count(*) as invoices
    from public.invoices ri
    where ri.id = any (v_ids)
    group by 1
  ) s on s.bucket = b.bucket;

  return jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'timezone', v_tz,
      'start', v_start, 'end', v_end, 'bucket', case when v_hourly then 'hour' else 'day' end),
    'summary', v_summary,
    'payment_methods', v_methods,
    'order_types', v_types,
    'top_items', v_items,
    'trend', v_trend
  );
end;
$$;

revoke all on function public.sales_report(uuid, date, date) from public, anon;
grant execute on function public.sales_report(uuid, date, date) to authenticated;
