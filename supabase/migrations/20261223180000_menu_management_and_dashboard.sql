-- Phase 2: menu management (images, archiving, audit, storage) and dashboard analytics.

-- ---------------------------------------------------------------------------
-- Hardening carried over from the Phase 1 audit: trigger-only functions are not
-- directly executable by API roles (EXECUTE is checked when a trigger is created,
-- not when it fires).
-- ---------------------------------------------------------------------------
revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.audit_change() from public, anon, authenticated;
revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.sync_user_email() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Menu items: images and soft archive
-- ---------------------------------------------------------------------------
alter table public.menu_items
  add column image_url text check (
    char_length(image_url) <= 500
    and (
      image_url ~ '^/images/menu/[a-z0-9-]+\.(jpg|jpeg|png|webp)$'
      or image_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/menu-images/[0-9a-f-]{36}/[a-z0-9-]+\.(jpg|jpeg|png|webp)$'
    )
  ),
  add column archived_at timestamptz;

create index menu_items_active_idx on public.menu_items (restaurant_id, sort_order) where archived_at is null;

-- Clients may change menu content but never move rows between restaurants.
revoke update on public.menu_categories from authenticated;
grant update (name, description, sort_order, is_active) on public.menu_categories to authenticated;

revoke update on public.menu_items from authenticated;
grant update (
  category_id, name, description, price, is_veg, is_available, sku, sort_order, image_url, archived_at
) on public.menu_items to authenticated;

-- Price, availability and archive changes are audited with a field-level diff.
create trigger menu_categories_audit
after insert or update on public.menu_categories
for each row execute function private.audit_change();

create trigger menu_items_audit
after insert or update on public.menu_items
for each row execute function private.audit_change();

-- ---------------------------------------------------------------------------
-- Storage: public menu images, writable only by owners/managers inside their
-- restaurant's folder ("<restaurant_id>/<file>").
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function private.storage_restaurant_id(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when (storage.foldername(p_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then ((storage.foldername(p_name))[1])::uuid
  end;
$$;

revoke all on function private.storage_restaurant_id(text) from public, anon;
grant execute on function private.storage_restaurant_id(text) to authenticated;

create policy "managers upload menu images" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'menu-images'
  and private.has_role(private.storage_restaurant_id(name), array['owner', 'manager']::public.member_role[])
);

create policy "managers delete menu images" on storage.objects
for delete to authenticated
using (
  bucket_id = 'menu-images'
  and private.has_role(private.storage_restaurant_id(name), array['owner', 'manager']::public.member_role[])
);

-- ---------------------------------------------------------------------------
-- Dashboard analytics. SECURITY INVOKER: every read goes through RLS, and
-- financial figures are returned only to owner, manager and cashier.
-- Ranges are computed in the restaurant's own time zone.
-- ---------------------------------------------------------------------------
create function public.dashboard_metrics(p_restaurant_id uuid, p_range text default 'today')
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
  v_local_now timestamp;
  v_start timestamptz;
  v_end timestamptz;
  v_unit text;
  v_step interval;
  v_finance boolean;
  v_revenue bigint;
  v_invoices bigint;
  v_summary jsonb;
  v_trend jsonb;
  v_top jsonb;
  v_payments jsonb := '[]'::jsonb;
  v_recent jsonb;
begin
  if p_restaurant_id is null or not private.is_member(p_restaurant_id) then
    raise exception 'Not a member of this restaurant' using errcode = '42501';
  end if;

  select r.timezone into v_tz from public.restaurants r where r.id = p_restaurant_id;
  v_local_now := now() at time zone v_tz;

  case p_range
    when 'today' then
      v_start := date_trunc('day', v_local_now) at time zone v_tz;
      v_end := (date_trunc('day', v_local_now) + interval '1 day') at time zone v_tz;
      v_unit := 'hour';
    when 'yesterday' then
      v_start := (date_trunc('day', v_local_now) - interval '1 day') at time zone v_tz;
      v_end := date_trunc('day', v_local_now) at time zone v_tz;
      v_unit := 'hour';
    when '7d' then
      v_start := (date_trunc('day', v_local_now) - interval '6 days') at time zone v_tz;
      v_end := (date_trunc('day', v_local_now) + interval '1 day') at time zone v_tz;
      v_unit := 'day';
    when '30d' then
      v_start := (date_trunc('day', v_local_now) - interval '29 days') at time zone v_tz;
      v_end := (date_trunc('day', v_local_now) + interval '1 day') at time zone v_tz;
      v_unit := 'day';
    else
      raise exception 'Unsupported range: %', p_range using errcode = '22023';
  end case;
  v_step := ('1 ' || v_unit)::interval;

  v_finance := private.has_role(p_restaurant_id, array['owner', 'manager', 'cashier']::public.member_role[]);

  if v_finance then
    select coalesce(sum(i.total), 0), count(*)
    into v_revenue, v_invoices
    from public.invoices i
    where i.restaurant_id = p_restaurant_id
      and i.status = 'issued'
      and i.issued_at >= v_start and i.issued_at < v_end;
  end if;

  select jsonb_build_object(
    'completed_orders', (
      select count(*) from public.orders o
      where o.restaurant_id = p_restaurant_id and o.status = 'paid'
        and o.closed_at >= v_start and o.closed_at < v_end
    ),
    'revenue', v_revenue,
    'invoice_count', v_invoices,
    'average_order_value', case when v_finance and v_invoices > 0 then round(v_revenue::numeric / v_invoices)::bigint end,
    'open_orders', (
      select count(*) from public.orders o
      where o.restaurant_id = p_restaurant_id and o.status in ('open', 'billed')
    ),
    'tables_total', (
      select count(*) from public.dining_tables t
      where t.restaurant_id = p_restaurant_id and t.is_active
    ),
    'tables_occupied', (
      select count(*) from public.dining_tables t
      where t.restaurant_id = p_restaurant_id and t.is_active and t.status = 'occupied'
    )
  ) into v_summary;

  select coalesce(jsonb_agg(jsonb_build_object(
      'bucket', to_char(b.bucket_local, case when v_unit = 'hour' then 'YYYY-MM-DD"T"HH24:00' else 'YYYY-MM-DD' end),
      'revenue', case when v_finance then coalesce(rev.amount, 0) end,
      'orders', coalesce(cnt.orders, 0)
    ) order by b.bucket_local), '[]'::jsonb)
  into v_trend
  from generate_series(v_start at time zone v_tz, (v_end at time zone v_tz) - v_step, v_step) as b (bucket_local)
  left join (
    select date_trunc(v_unit, i.issued_at at time zone v_tz) as bucket_local, sum(i.total) as amount
    from public.invoices i
    where i.restaurant_id = p_restaurant_id and i.status = 'issued'
      and i.issued_at >= v_start and i.issued_at < v_end
    group by 1
  ) rev on rev.bucket_local = b.bucket_local
  left join (
    select date_trunc(v_unit, o.closed_at at time zone v_tz) as bucket_local, count(*) as orders
    from public.orders o
    where o.restaurant_id = p_restaurant_id and o.status = 'paid'
      and o.closed_at >= v_start and o.closed_at < v_end
    group by 1
  ) cnt on cnt.bucket_local = b.bucket_local;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.quantity desc, x.name), '[]'::jsonb)
  into v_top
  from (
    select
      oi.item_name as name,
      oi.menu_item_id,
      mi.image_url,
      mi.is_veg,
      sum(oi.quantity)::integer as quantity,
      case when v_finance then sum(oi.quantity * oi.unit_price) end as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.menu_items mi on mi.id = oi.menu_item_id
    where o.restaurant_id = p_restaurant_id and o.status = 'paid'
      and o.closed_at >= v_start and o.closed_at < v_end
      and oi.kitchen_status <> 'cancelled'
    group by oi.item_name, oi.menu_item_id, mi.image_url, mi.is_veg
    order by quantity desc, name
    limit 5
  ) x;

  if v_finance then
    select coalesce(jsonb_agg(jsonb_build_object('method', m.method, 'amount', m.amount, 'count', m.payments)
      order by m.amount desc), '[]'::jsonb)
    into v_payments
    from (
      select p.method, sum(p.amount) as amount, count(*) as payments
      from public.payments p
      join public.invoices i on i.id = p.invoice_id
      where p.restaurant_id = p_restaurant_id and i.status = 'issued'
        and p.created_at >= v_start and p.created_at < v_end
      group by p.method
    ) m;
  end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  into v_recent
  from (
    select
      o.id,
      o.order_number,
      o.type,
      o.status,
      o.created_at,
      o.closed_at,
      t.label as table_label,
      (
        select coalesce(sum(oi.quantity), 0)::integer from public.order_items oi
        where oi.order_id = o.id and oi.kitchen_status <> 'cancelled'
      ) as item_count,
      inv.id is not null as invoiced,
      case when v_finance then coalesce(inv.total, (
        select coalesce(sum(oi.quantity * oi.unit_price), 0) from public.order_items oi
        where oi.order_id = o.id and oi.kitchen_status <> 'cancelled'
      )) end as amount
    from public.orders o
    left join public.dining_tables t on t.id = o.table_id
    left join public.invoices inv on inv.order_id = o.id and inv.status = 'issued'
    where o.restaurant_id = p_restaurant_id
    order by o.created_at desc
    limit 8
  ) r;

  return jsonb_build_object(
    'range', jsonb_build_object('key', p_range, 'start', v_start, 'end', v_end, 'bucket', v_unit, 'timezone', v_tz),
    'can_view_finance', v_finance,
    'summary', v_summary,
    'trend', v_trend,
    'top_items', v_top,
    'payment_methods', v_payments,
    'recent_orders', v_recent
  );
end;
$$;

revoke all on function public.dashboard_metrics(uuid, text) from public, anon;
grant execute on function public.dashboard_metrics(uuid, text) to authenticated;
