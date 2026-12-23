-- The Urban Kitchen: primary demo restaurant. Idempotent: fixed ids + ON CONFLICT, never deletes.
-- Transaction history is generated once (only while the restaurant has no orders) so the
-- dashboard has real rows to aggregate. Totals follow the same rules as src/lib/money.ts.
-- Run through `npm run db:seed`, which substitutes __DEMO_PASSWORD__ from .env.local.

begin;

-- ---------------------------------------------------------------------------
-- Staff accounts
-- ---------------------------------------------------------------------------
create temp table seed_users (
  id uuid primary key, email text not null, full_name text not null, password text not null
) on commit drop;
insert into seed_users values
  ('d0000000-0000-4000-8000-000000000008', 'owner@urbankitchen.example.com', 'Rahul Kapoor', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000009', 'manager@urbankitchen.example.com', 'Sneha Reddy', '__DEMO_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000010', 'cashier@urbankitchen.example.com', 'Arjun Nair', '__DEMO_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000011', 'waiter@urbankitchen.example.com', 'Vikram Joshi', '__DEMO_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000012', 'kitchen@urbankitchen.example.com', 'Farhan Qureshi', '__DEMO_PASSWORD__');

-- Refuse to touch an existing account whose fixed id or email belongs to someone else.
do $$
begin
  if exists (
    select 1 from seed_users s join auth.users u on u.id = s.id where lower(u.email) <> lower(s.email)
  ) or exists (
    select 1 from seed_users s join auth.users u on lower(u.email) = lower(s.email) where u.id <> s.id
  ) then
    raise exception 'Seed refused: a fixed demo user id or email belongs to a different account';
  end if;
end $$;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt(u.password, extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name), now(), now(),
  '', '', '', ''
from seed_users u
-- Existing accounts keep their password; rotate with `npm run db:rotate-passwords`.
on conflict (id) do update
set email_confirmed_at = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at),
    updated_at = now();

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select
  u.id, u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  now(), now(), now()
from auth.users u
where u.id between 'd0000000-0000-4000-8000-000000000008' and 'd0000000-0000-4000-8000-000000000012'
on conflict (provider_id, provider) do nothing;

-- ---------------------------------------------------------------------------
-- Restaurant and membership
-- ---------------------------------------------------------------------------
insert into public.restaurants (
  id, name, legal_name, gstin, phone, email, address, currency, timezone,
  tax_rate_bps, service_charge_bps, invoice_prefix, receipt_footer, created_by
) values (
  'c1000000-0000-4000-8000-000000000001', 'The Urban Kitchen', 'Urban Kitchen Hospitality LLP',
  '27AAGFU4321M1Z8', '+91 22 4000 7788', 'hello@urbankitchen.example.com',
  'Ground Floor, Palladium Annexe, Senapati Bapat Marg, Lower Parel, Mumbai, Maharashtra 400013',
  'INR', 'Asia/Kolkata', 500, 0, 'TUK',
  'Thank you for dining at The Urban Kitchen! GST @5% included as applicable.',
  'd0000000-0000-4000-8000-000000000008'
)
on conflict (id) do nothing;

insert into public.counters (restaurant_id, kind)
select 'c1000000-0000-4000-8000-000000000001', k
from unnest(enum_range(null::public.counter_kind)) as k
on conflict do nothing;

insert into public.restaurant_members (restaurant_id, user_id, role) values
  ('c1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000008', 'owner'),
  ('c1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000009', 'manager'),
  ('c1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000010', 'cashier'),
  ('c1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000011', 'waiter'),
  ('c1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000012', 'kitchen')
on conflict (restaurant_id, user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Menu: 6 categories, 38 items (prices in paise, photos in public/images/menu)
-- ---------------------------------------------------------------------------
insert into public.menu_categories (restaurant_id, name, description, sort_order)
select 'c1000000-0000-4000-8000-000000000001', v.name, v.description, v.sort_order
from (values
  ('Starters', 'Small plates from the tandoor and wok', 1),
  ('Main Course', 'Slow-cooked curries, vegetarian and non-vegetarian', 2),
  ('Indian Breads', 'Fresh from the clay oven', 3),
  ('Rice and Biryani', 'Long-grain basmati, dum-cooked', 4),
  ('Beverages', 'Hot and cold drinks', 5),
  ('Desserts', 'Traditional sweets and a few indulgences', 6)
) as v (name, description, sort_order)
on conflict (restaurant_id, name) do nothing;

insert into public.menu_items (
  restaurant_id, category_id, name, description, price, is_veg, is_available, sku, sort_order, image_url
)
select
  'c1000000-0000-4000-8000-000000000001', c.id, v.name, v.description, v.price, v.is_veg,
  v.is_available, v.sku, v.sort_order, '/images/menu/' || v.image || '.jpg'
from (values
  ('Starters', 'Paneer Tikka', 'Char-grilled cottage cheese, peppers and onion, mint chutney', 32900, true, true, 'UK-ST01', 1, 'paneer-tikka'),
  ('Starters', 'Hara Bhara Kebab', 'Spinach, green pea and potato patties', 25900, true, true, 'UK-ST02', 2, 'hara-bhara-kebab'),
  ('Starters', 'Chilli Paneer', 'Wok-tossed paneer, capsicum, soy and green chilli', 29900, true, true, 'UK-ST03', 3, 'chilli-paneer'),
  ('Starters', 'Veg Spring Rolls', 'Crisp rolls of cabbage and carrot, sweet chilli dip', 22900, true, true, 'UK-ST04', 4, 'veg-spring-rolls'),
  ('Starters', 'Chicken 65', 'Spicy fried chicken with curry leaves', 34900, false, true, 'UK-ST05', 5, 'chicken-65'),
  ('Starters', 'Murgh Malai Tikka', 'Cream and cheese marinated chicken from the tandoor', 38900, false, true, 'UK-ST06', 6, 'murgh-malai-tikka'),
  ('Starters', 'Tandoori Prawns', 'Jumbo prawns in ajwain and chilli marinade', 54900, false, true, 'UK-ST07', 7, 'tandoori-prawns'),
  ('Main Course', 'Paneer Butter Masala', 'Paneer in a rich tomato and butter gravy', 34900, true, true, 'UK-MC01', 1, 'paneer-butter-masala'),
  ('Main Course', 'Dal Makhani', 'Black lentils slow-cooked overnight with butter and cream', 28900, true, true, 'UK-MC02', 2, 'dal-makhani'),
  ('Main Course', 'Palak Paneer', 'Paneer in a smooth spiced spinach gravy', 32900, true, true, 'UK-MC03', 3, 'palak-paneer'),
  ('Main Course', 'Kadai Vegetables', 'Seasonal vegetables in kadai masala', 29900, true, true, 'UK-MC04', 4, 'kadai-vegetables'),
  ('Main Course', 'Butter Chicken', 'Tandoori chicken in silky makhani gravy', 42900, false, true, 'UK-MC05', 5, 'butter-chicken'),
  ('Main Course', 'Chicken Tikka Masala', 'Charred chicken tikka in onion-tomato masala', 41900, false, true, 'UK-MC06', 6, 'chicken-tikka-masala'),
  ('Main Course', 'Mutton Rogan Josh', 'Kashmiri-style slow-cooked mutton', 52900, false, true, 'UK-MC07', 7, 'mutton-rogan-josh'),
  ('Main Course', 'Goan Fish Curry', 'Kingfish in coconut and kokum curry', 48900, false, true, 'UK-MC08', 8, 'goan-fish-curry'),
  ('Indian Breads', 'Tandoori Roti', 'Whole-wheat flatbread', 4500, true, true, 'UK-BR01', 1, 'tandoori-roti'),
  ('Indian Breads', 'Butter Naan', 'Leavened bread finished with butter', 6900, true, true, 'UK-BR02', 2, 'butter-naan'),
  ('Indian Breads', 'Garlic Naan', 'Naan with garlic and coriander', 8900, true, true, 'UK-BR03', 3, 'garlic-naan'),
  ('Indian Breads', 'Lachha Paratha', 'Flaky layered wheat paratha', 7900, true, true, 'UK-BR04', 4, 'lachha-paratha'),
  ('Indian Breads', 'Cheese Naan', 'Naan stuffed with molten cheese', 11900, true, true, 'UK-BR05', 5, 'cheese-naan'),
  ('Indian Breads', 'Missi Roti', 'Gram flour and wheat flatbread with spices', 5900, true, true, 'UK-BR06', 6, 'missi-roti'),
  ('Rice and Biryani', 'Steamed Basmati Rice', 'Plain long-grain basmati', 17900, true, true, 'UK-RB01', 1, 'steamed-basmati-rice'),
  ('Rice and Biryani', 'Jeera Rice', 'Basmati tempered with cumin and ghee', 19900, true, true, 'UK-RB02', 2, 'jeera-rice'),
  ('Rice and Biryani', 'Veg Dum Biryani', 'Vegetables and saffron rice, sealed and slow-cooked', 32900, true, true, 'UK-RB03', 3, 'veg-dum-biryani'),
  ('Rice and Biryani', 'Hyderabadi Chicken Biryani', 'Kacchi-style chicken biryani with raita', 38900, false, true, 'UK-RB04', 4, 'hyderabadi-chicken-biryani'),
  ('Rice and Biryani', 'Mutton Biryani', 'Slow-cooked mutton and saffron rice', 46900, false, true, 'UK-RB05', 5, 'mutton-biryani'),
  ('Rice and Biryani', 'Egg Biryani', 'Masala eggs layered with spiced rice', 29900, false, true, 'UK-RB06', 6, 'egg-biryani'),
  ('Beverages', 'Masala Chai', 'Spiced milk tea', 7900, true, true, 'UK-BV01', 1, 'masala-chai'),
  ('Beverages', 'Filter Coffee', 'South Indian decoction coffee', 9900, true, true, 'UK-BV02', 2, 'filter-coffee'),
  ('Beverages', 'Sweet Lassi', 'Churned sweet yoghurt with pistachio', 12900, true, true, 'UK-BV03', 3, 'sweet-lassi'),
  ('Beverages', 'Mango Lassi', 'Alphonso mango and yoghurt', 14900, true, true, 'UK-BV04', 4, 'mango-lassi'),
  ('Beverages', 'Fresh Lime Soda', 'Sweet or salted, with mint', 10900, true, true, 'UK-BV05', 5, 'fresh-lime-soda'),
  ('Beverages', 'Cold Coffee', 'Blended iced coffee with vanilla ice cream', 16900, true, true, 'UK-BV06', 6, 'cold-coffee'),
  ('Desserts', 'Gulab Jamun', 'Two milk dumplings in rose-cardamom syrup', 13900, true, true, 'UK-DS01', 1, 'gulab-jamun'),
  ('Desserts', 'Rasmalai', 'Cottage cheese discs in saffron milk', 16900, true, true, 'UK-DS02', 2, 'rasmalai'),
  ('Desserts', 'Kulfi Falooda', 'Malai kulfi with vermicelli, rose syrup and basil seeds', 18900, true, true, 'UK-DS03', 3, 'kulfi-falooda'),
  ('Desserts', 'Gajar Halwa', 'Seasonal carrot pudding with nuts', 15900, true, false, 'UK-DS04', 4, 'gajar-halwa'),
  ('Desserts', 'Brownie with Ice Cream', 'Warm walnut brownie, vanilla ice cream, chocolate sauce', 22900, true, true, 'UK-DS05', 5, 'brownie-ice-cream')
) as v (category, name, description, price, is_veg, is_available, sku, sort_order, image)
join public.menu_categories c
  on c.restaurant_id = 'c1000000-0000-4000-8000-000000000001' and c.name = v.category
on conflict (restaurant_id, category_id, name) do nothing;

-- ---------------------------------------------------------------------------
-- Floor, customers, inventory
-- ---------------------------------------------------------------------------
insert into public.dining_tables (restaurant_id, label, area, capacity, sort_order)
select 'c1000000-0000-4000-8000-000000000001', v.label, v.area, v.capacity, v.sort_order
from (values
  ('M1', 'Main Dining', 2, 1), ('M2', 'Main Dining', 2, 2), ('M3', 'Main Dining', 4, 3), ('M4', 'Main Dining', 4, 4),
  ('M5', 'Main Dining', 4, 5), ('M6', 'Main Dining', 4, 6), ('M7', 'Main Dining', 6, 7), ('M8', 'Main Dining', 6, 8),
  ('W1', 'Window', 2, 9), ('W2', 'Window', 2, 10), ('W3', 'Window', 4, 11), ('W4', 'Window', 4, 12),
  ('P1', 'Patio', 4, 13), ('P2', 'Patio', 6, 14), ('P3', 'Patio', 8, 15),
  ('PR1', 'Private Room', 12, 16)
) as v (label, area, capacity, sort_order)
on conflict (restaurant_id, label) do nothing;

insert into public.customers (restaurant_id, name, phone, email, notes)
select 'c1000000-0000-4000-8000-000000000001', v.name, v.phone, v.email, v.notes
from (values
  ('Ananya Iyer', '+919000000201', 'ananya.iyer@example.com', 'Prefers window seating'),
  ('Rohit Malhotra', '+919000000202', null, 'Regular Friday dinner for 4'),
  ('Meghna Shah', '+919000000203', 'meghna.shah@example.com', 'Jain preferences on request'),
  ('Karan Mehra', '+919000000204', null, 'Allergic to peanuts'),
  ('Priyanka Desai', '+919000000205', 'priyanka.desai@example.com', null),
  ('Imran Khan', '+919000000206', null, 'Corporate lunches, GST invoice needed'),
  ('Nisha Pillai', '+919000000207', 'nisha.pillai@example.com', null),
  ('Siddharth Rao', '+919000000208', null, 'Birthday on 14 Feb')
) as v (name, phone, email, notes)
on conflict (restaurant_id, phone) do nothing;

insert into public.inventory_items (restaurant_id, name, unit, quantity_on_hand, reorder_level)
select 'c1000000-0000-4000-8000-000000000001', v.name, v.unit, v.qty, v.reorder
from (values
  ('Paneer', 'kg', 14.000, 6.000),
  ('Chicken (boneless)', 'kg', 22.000, 10.000),
  ('Mutton', 'kg', 4.500, 6.000),
  ('Basmati Rice', 'kg', 48.000, 20.000),
  ('Butter', 'kg', 7.000, 5.000),
  ('Fresh Cream', 'l', 2.500, 4.000),
  ('Tomatoes', 'kg', 18.000, 10.000),
  ('Onions', 'kg', 30.000, 12.000),
  ('Maida', 'kg', 25.000, 10.000),
  ('Milk', 'l', 24.000, 12.000)
) as v (name, unit, qty, reorder)
on conflict (restaurant_id, name) do nothing;

-- Photos for the matching dishes on the second demo restaurant's menu.
update public.menu_items mi
set image_url = '/images/menu/' || v.image || '.jpg'
from (values
  ('Paneer Tikka', 'paneer-tikka'), ('Hara Bhara Kebab', 'hara-bhara-kebab'), ('Chilli Paneer', 'chilli-paneer'),
  ('Chicken 65', 'chicken-65'), ('Paneer Butter Masala', 'paneer-butter-masala'), ('Dal Makhani', 'dal-makhani'),
  ('Palak Paneer', 'palak-paneer'), ('Butter Chicken', 'butter-chicken'), ('Chicken Tikka Masala', 'chicken-tikka-masala'),
  ('Mutton Rogan Josh', 'mutton-rogan-josh'), ('Goan Fish Curry', 'goan-fish-curry'), ('Tandoori Roti', 'tandoori-roti'),
  ('Butter Naan', 'butter-naan'), ('Garlic Naan', 'garlic-naan'), ('Lachha Paratha', 'lachha-paratha'),
  ('Cheese Naan', 'cheese-naan'), ('Steamed Basmati Rice', 'steamed-basmati-rice'), ('Jeera Rice', 'jeera-rice'),
  ('Veg Dum Biryani', 'veg-dum-biryani'), ('Chicken Dum Biryani', 'hyderabadi-chicken-biryani'),
  ('Mutton Biryani', 'mutton-biryani'), ('Gulab Jamun (2 pcs)', 'gulab-jamun'), ('Rasmalai', 'rasmalai'),
  ('Kulfi Falooda', 'kulfi-falooda'), ('Gajar Halwa', 'gajar-halwa'), ('Masala Chai', 'masala-chai'),
  ('Filter Coffee', 'filter-coffee'), ('Sweet Lassi', 'sweet-lassi'), ('Mango Lassi', 'mango-lassi'),
  ('Fresh Lime Soda', 'fresh-lime-soda')
) as v (name, image)
where mi.restaurant_id = 'a1000000-0000-4000-8000-000000000001'
  and mi.name = v.name
  and mi.image_url is null;

-- ---------------------------------------------------------------------------
-- 30 days of transaction history + a few live orders (generated once)
-- ---------------------------------------------------------------------------
do $$
declare
  v_rid constant uuid := 'c1000000-0000-4000-8000-000000000001';
  v_tz constant text := 'Asia/Kolkata';
  v_waiter constant uuid := 'd0000000-0000-4000-8000-000000000011';
  v_cashier constant uuid := 'd0000000-0000-4000-8000-000000000010';
  v_restaurant jsonb;
  v_today date := (now() at time zone v_tz)::date;
  v_day date;
  v_count integer;
  v_order_no bigint := 0;
  v_invoice_no bigint := 0;
  v_kot bigint := 0;
  v_order_id uuid;
  v_invoice_id uuid;
  v_table_id uuid;
  v_table_label text;
  v_type public.order_type;
  v_created timestamptz;
  v_closed timestamptz;
  v_minutes integer;
  v_item record;
  v_qty integer;
  v_subtotal bigint;
  v_discount_bps integer;
  v_discount bigint;
  v_tax bigint;
  v_total bigint;
  v_lines jsonb;
  v_method public.payment_method;
  v_first bigint;
  v_r double precision;
  v_live record;
begin
  if exists (select 1 from public.orders where restaurant_id = v_rid) then
    return;
  end if;

  perform setseed(0.2026);

  select jsonb_build_object('name', name, 'legal_name', legal_name, 'gstin', gstin, 'address', address, 'phone', phone)
  into v_restaurant from public.restaurants where id = v_rid;

  for d in reverse 29..0 loop
    v_day := v_today - d;
    v_count := 12 + floor(random() * 9)::integer
      + case when extract(isodow from v_day) in (5, 6, 7) then 8 else 0 end;

    -- 40% lunch (12:00-15:30), 60% dinner (19:00-23:00), local time. Visiting the times in
    -- order keeps order and invoice numbers chronological, as GST invoicing requires.
    for v_minutes in
      select m from (
        select case
          when random() < 0.4 then 12 * 60 + floor(random() * 210)::integer
          else 19 * 60 + floor(random() * 240)::integer
        end as m
        from generate_series(1, v_count)
      ) as slots
      order by m
    loop
      v_created := (v_day::timestamp + make_interval(mins => v_minutes)) at time zone v_tz;
      v_closed := v_created + make_interval(mins => 35 + floor(random() * 45)::integer);
      continue when v_closed > now() - interval '5 minutes';

      v_r := random();
      v_type := case when v_r < 0.7 then 'dine_in' when v_r < 0.93 then 'takeaway' else 'delivery' end;
      v_table_id := null;
      v_table_label := null;
      if v_type = 'dine_in' then
        select id, label into v_table_id, v_table_label
        from public.dining_tables where restaurant_id = v_rid and is_active order by random() limit 1;
      end if;

      v_order_no := v_order_no + 1;
      v_kot := v_kot + 1;
      insert into public.orders (
        restaurant_id, order_number, type, status, table_id, guests, created_by, closed_at, created_at, updated_at
      ) values (
        v_rid, v_order_no, v_type, 'paid', v_table_id,
        case when v_type = 'dine_in' then 1 + floor(random() * 5)::integer end,
        v_waiter, v_closed, v_created, v_closed
      ) returning id into v_order_id;

      v_subtotal := 0;
      v_lines := '[]'::jsonb;
      for v_item in
        select id, name, price from public.menu_items
        where restaurant_id = v_rid and is_available and archived_at is null
        order by random()
        limit 2 + floor(random() * 4)::integer
      loop
        v_qty := 1 + (random() < 0.3)::integer;
        insert into public.order_items (
          restaurant_id, order_id, menu_item_id, item_name, unit_price, quantity, kitchen_status,
          kot_number, sent_at, ready_at, served_at, created_by, created_at, updated_at
        ) values (
          v_rid, v_order_id, v_item.id, v_item.name, v_item.price, v_qty, 'served',
          v_kot, v_created + interval '2 minutes', v_created + interval '18 minutes',
          v_created + interval '22 minutes', v_waiter, v_created, v_closed
        );
        v_subtotal := v_subtotal + v_item.price * v_qty;
        v_lines := v_lines || jsonb_build_object(
          'name', v_item.name, 'unit_price', v_item.price, 'quantity', v_qty, 'line_total', v_item.price * v_qty);
      end loop;

      v_discount_bps := case when random() < 0.12 then 1000 else 0 end;
      v_discount := round(v_subtotal * v_discount_bps / 10000.0);
      v_tax := round((v_subtotal - v_discount) * 500 / 10000.0);
      v_total := v_subtotal - v_discount + v_tax;
      v_invoice_no := v_invoice_no + 1;

      insert into public.invoices (
        restaurant_id, order_id, invoice_number, sequence, subtotal, discount, service_charge, tax, total,
        tax_rate_bps, service_charge_bps, status, snapshot, issued_by, issued_at
      ) values (
        v_rid, v_order_id, 'TUK-' || lpad(v_invoice_no::text, 6, '0'), v_invoice_no,
        v_subtotal, v_discount, 0, v_tax, v_total, 500, 0, 'issued',
        jsonb_build_object(
          'restaurant', v_restaurant,
          'order', jsonb_build_object('number', v_order_no, 'type', v_type, 'table', v_table_label),
          'lines', v_lines,
          'discount', case when v_discount_bps > 0 then jsonb_build_object('type', 'percent', 'bps', v_discount_bps) end,
          'tax_rate_bps', 500,
          'service_charge_bps', 0
        ),
        v_cashier, v_closed - interval '3 minutes'
      ) returning id into v_invoice_id;

      v_r := random();
      v_method := case when v_r < 0.45 then 'upi' when v_r < 0.75 then 'card' else 'cash' end;
      if random() < 0.08 then
        v_first := round(v_total / 2.0);
        insert into public.payments (restaurant_id, invoice_id, method, amount, tendered, reference, received_by, created_at)
        values
          (v_rid, v_invoice_id, 'cash', v_first, ceil(v_first / 10000.0) * 10000, null, v_cashier, v_closed - interval '1 minute'),
          (v_rid, v_invoice_id, 'upi', v_total - v_first, null, 'UPI' || upper(substr(md5(random()::text), 1, 10)), v_cashier, v_closed - interval '1 minute');
      else
        insert into public.payments (restaurant_id, invoice_id, method, amount, tendered, reference, received_by, created_at)
        values (
          v_rid, v_invoice_id, v_method, v_total,
          case when v_method = 'cash' then ceil(v_total / 10000.0) * 10000 end,
          case
            when v_method = 'upi' then 'UPI' || upper(substr(md5(random()::text), 1, 10))
            when v_method = 'card' then 'CARD-' || lpad(floor(random() * 10000)::text, 4, '0')
          end,
          v_cashier, v_closed - interval '1 minute'
        );
      end if;
    end loop;
  end loop;

  -- Live service: four open orders at tables, items at different kitchen stages.
  for v_live in
    select * from (values
      ('M3', 38, 'served'::public.kitchen_status, 3),
      ('W3', 22, 'ready'::public.kitchen_status, 2),
      ('P2', 14, 'preparing'::public.kitchen_status, 4),
      ('M6', 6, 'pending'::public.kitchen_status, 3)
    ) as l (label, minutes_ago, kitchen_status, guests)
  loop
    select id into v_table_id from public.dining_tables where restaurant_id = v_rid and label = v_live.label;
    v_order_no := v_order_no + 1;
    v_kot := v_kot + 1;
    v_created := now() - make_interval(mins => v_live.minutes_ago);
    insert into public.orders (restaurant_id, order_number, type, status, table_id, guests, created_by, created_at, updated_at)
    values (v_rid, v_order_no, 'dine_in', 'open', v_table_id, v_live.guests, v_waiter, v_created, v_created)
    returning id into v_order_id;

    insert into public.order_items (
      restaurant_id, order_id, menu_item_id, item_name, unit_price, quantity, kitchen_status,
      kot_number, sent_at, ready_at, served_at, created_by, created_at, updated_at
    )
    select v_rid, v_order_id, mi.id, mi.name, mi.price, 1, v_live.kitchen_status, v_kot,
      v_created + interval '1 minute',
      case when v_live.kitchen_status in ('ready', 'served') then v_created + interval '15 minutes' end,
      case when v_live.kitchen_status = 'served' then v_created + interval '18 minutes' end,
      v_waiter, v_created, v_created
    from (
      select id, name, price from public.menu_items
      where restaurant_id = v_rid and is_available and archived_at is null
      order by random() limit 3
    ) mi;

    update public.dining_tables set status = 'occupied' where id = v_table_id;
  end loop;

  update public.orders o
  set subtotal = coalesce((
    select sum(oi.quantity * oi.unit_price) from public.order_items oi
    where oi.order_id = o.id and oi.kitchen_status <> 'cancelled'
  ), 0)
  where o.restaurant_id = v_rid;

  update public.counters set last_value = v_order_no where restaurant_id = v_rid and kind = 'order';
  update public.counters set last_value = v_invoice_no where restaurant_id = v_rid and kind = 'invoice';
  update public.counters set last_value = v_kot where restaurant_id = v_rid and kind = 'kot';
end;
$$;

commit;

select
  (select count(*) from public.menu_categories where restaurant_id = 'c1000000-0000-4000-8000-000000000001') as categories,
  (select count(*) from public.menu_items where restaurant_id = 'c1000000-0000-4000-8000-000000000001') as items,
  (select count(*) from public.menu_items where restaurant_id = 'c1000000-0000-4000-8000-000000000001' and image_url is not null) as with_photo,
  (select count(*) from public.orders where restaurant_id = 'c1000000-0000-4000-8000-000000000001') as orders,
  (select count(*) from public.invoices where restaurant_id = 'c1000000-0000-4000-8000-000000000001') as invoices,
  (select count(*) from public.payments where restaurant_id = 'c1000000-0000-4000-8000-000000000001') as payments,
  (select count(*) from public.orders where restaurant_id = 'c1000000-0000-4000-8000-000000000001' and status = 'open') as open_orders;
