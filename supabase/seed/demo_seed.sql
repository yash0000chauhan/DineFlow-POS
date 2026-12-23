-- DineFlow POS demo data. Idempotent: fixed ids + ON CONFLICT, never deletes.
-- Run through `npm run db:seed`, which substitutes __DEMO_PASSWORD__ from .env.local.

begin;

-- ---------------------------------------------------------------------------
-- Demo auth users (email confirmed, password from DEMO_PASSWORD)
-- ---------------------------------------------------------------------------
create temp table seed_users (
  id uuid primary key, email text not null, full_name text not null, password text not null
) on commit drop;
insert into seed_users values
  ('d0000000-0000-4000-8000-000000000001', 'owner@spiceroute.example.com', 'Aarav Mehta', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000002', 'manager@spiceroute.example.com', 'Priya Sharma', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000003', 'cashier@spiceroute.example.com', 'Rohan Verma', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000004', 'waiter@spiceroute.example.com', 'Kabir Singh', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000005', 'kitchen@spiceroute.example.com', 'Meera Iyer', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000006', 'owner@coastalcurry.example.com', 'Anjali Nair', '__DEMO_PRIVATE_PASSWORD__'),
  ('d0000000-0000-4000-8000-000000000007', 'qa.onboarding@dineflow.example.com', 'QA Onboarding', '__DEMO_PRIVATE_PASSWORD__');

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
where u.id in (select id from seed_users)
on conflict (provider_id, provider) do nothing;

-- Profiles are created by the on_auth_user_created trigger; fill names for pre-existing rows.
insert into public.profiles (id, full_name)
select u.id, u.raw_user_meta_data ->> 'full_name'
from auth.users u
where u.id in (select id from seed_users)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Restaurants
-- ---------------------------------------------------------------------------
insert into public.restaurants (
  id, name, legal_name, gstin, phone, email, address, currency, timezone,
  tax_rate_bps, service_charge_bps, invoice_prefix, receipt_footer, created_by
) values
  (
    'a1000000-0000-4000-8000-000000000001', 'Spice Route Bistro', 'Spice Route Hospitality Pvt Ltd',
    '29AABCS1234F1Z5', '+91 80 4000 1234', 'hello@spiceroute.example.com',
    '12, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038', 'INR', 'Asia/Kolkata',
    500, 0, 'SRB', 'Thank you for dining with us! Prices include applicable GST.',
    'd0000000-0000-4000-8000-000000000001'
  ),
  (
    'b1000000-0000-4000-8000-000000000001', 'Coastal Curry House', 'Coastal Curry House LLP',
    '32AAFCC5678K1Z2', '+91 484 400 5678', 'hello@coastalcurry.example.com',
    '45, Marine Drive, Ernakulam, Kochi, Kerala 682031', 'INR', 'Asia/Kolkata',
    500, 500, 'CCH', 'Nanni! Visit again.',
    'd0000000-0000-4000-8000-000000000006'
  )
on conflict (id) do nothing;

insert into public.counters (restaurant_id, kind)
select r.id, k
from public.restaurants r
cross join unnest(enum_range(null::public.counter_kind)) as k
where r.id in ('a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001')
on conflict do nothing;

insert into public.restaurant_members (restaurant_id, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'manager'),
  ('a1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003', 'cashier'),
  ('a1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000004', 'waiter'),
  ('a1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000005', 'kitchen'),
  ('b1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000006', 'owner')
on conflict (restaurant_id, user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Spice Route Bistro: menu
-- ---------------------------------------------------------------------------
insert into public.menu_categories (restaurant_id, name, description, sort_order)
select 'a1000000-0000-4000-8000-000000000001', v.name, v.description, v.sort_order
from (values
  ('Starters', 'Small plates to begin', 1),
  ('Tandoor', 'From the clay oven', 2),
  ('Main Course - Veg', 'Vegetarian curries', 3),
  ('Main Course - Non-Veg', 'Chicken, mutton and seafood curries', 4),
  ('Breads', 'Fresh from the tandoor', 5),
  ('Rice & Biryani', 'Basmati rice dishes', 6),
  ('Desserts', 'Traditional sweets', 7),
  ('Beverages', 'Hot and cold drinks', 8)
) as v (name, description, sort_order)
on conflict (restaurant_id, name) do nothing;

insert into public.menu_items (restaurant_id, category_id, name, description, price, is_veg, is_available, sku, sort_order)
select 'a1000000-0000-4000-8000-000000000001', c.id, v.name, v.description, v.price, v.is_veg, v.is_available, v.sku, v.sort_order
from (values
  ('Starters', 'Paneer Tikka', 'Char-grilled cottage cheese with peppers and onion', 32000, true, true, 'ST-01', 1),
  ('Starters', 'Hara Bhara Kebab', 'Spinach, peas and potato patties', 24000, true, true, 'ST-02', 2),
  ('Starters', 'Chilli Paneer', 'Indo-Chinese wok-tossed paneer', 28000, true, true, 'ST-03', 3),
  ('Starters', 'Chicken 65', 'Spicy fried chicken with curry leaves', 32000, false, true, 'ST-04', 4),
  ('Starters', 'Amritsari Fish', 'Gram-flour battered fried fish', 38000, false, true, 'ST-05', 5),
  ('Starters', 'Masala Papad', 'Roasted papad with onion-tomato topping', 9000, true, true, 'ST-06', 6),
  ('Tandoor', 'Tandoori Chicken (Half)', 'Yoghurt and spice marinated chicken', 36000, false, true, 'TD-01', 1),
  ('Tandoor', 'Chicken Malai Tikka', 'Cream and cheese marinated chicken', 38000, false, true, 'TD-02', 2),
  ('Tandoor', 'Mutton Seekh Kebab', 'Minced mutton skewers', 42000, false, true, 'TD-03', 3),
  ('Tandoor', 'Tandoori Mushroom', 'Spiced button mushrooms', 26000, true, true, 'TD-04', 4),
  ('Main Course - Veg', 'Paneer Butter Masala', 'Paneer in a rich tomato-butter gravy', 32000, true, true, 'MV-01', 1),
  ('Main Course - Veg', 'Dal Makhani', 'Black lentils slow-cooked overnight', 26000, true, true, 'MV-02', 2),
  ('Main Course - Veg', 'Kadai Paneer', 'Paneer with peppers and kadai masala', 31000, true, true, 'MV-03', 3),
  ('Main Course - Veg', 'Malai Kofta', 'Paneer-potato dumplings in cashew gravy', 29000, true, true, 'MV-04', 4),
  ('Main Course - Veg', 'Palak Paneer', 'Paneer in spiced spinach puree', 30000, true, true, 'MV-05', 5),
  ('Main Course - Veg', 'Jeera Aloo', 'Cumin-tempered potatoes', 19000, true, true, 'MV-06', 6),
  ('Main Course - Non-Veg', 'Butter Chicken', 'Tandoori chicken in makhani gravy', 38000, false, true, 'MN-01', 1),
  ('Main Course - Non-Veg', 'Chicken Tikka Masala', 'Chicken tikka in onion-tomato masala', 37000, false, true, 'MN-02', 2),
  ('Main Course - Non-Veg', 'Mutton Rogan Josh', 'Kashmiri-style slow-cooked mutton', 46000, false, true, 'MN-03', 3),
  ('Main Course - Non-Veg', 'Goan Fish Curry', 'Kingfish in coconut-kokum curry', 42000, false, true, 'MN-04', 4),
  ('Breads', 'Tandoori Roti', 'Whole-wheat flatbread', 4000, true, true, 'BR-01', 1),
  ('Breads', 'Butter Naan', 'Leavened bread with butter', 6000, true, true, 'BR-02', 2),
  ('Breads', 'Garlic Naan', 'Naan with garlic and coriander', 7500, true, true, 'BR-03', 3),
  ('Breads', 'Lachha Paratha', 'Layered flaky paratha', 6500, true, true, 'BR-04', 4),
  ('Breads', 'Cheese Naan', 'Naan stuffed with cheese', 9000, true, true, 'BR-05', 5),
  ('Rice & Biryani', 'Steamed Basmati Rice', 'Plain long-grain rice', 15000, true, true, 'RB-01', 1),
  ('Rice & Biryani', 'Jeera Rice', 'Basmati tempered with cumin', 18000, true, true, 'RB-02', 2),
  ('Rice & Biryani', 'Veg Dum Biryani', 'Vegetables and rice sealed and slow-cooked', 28000, true, true, 'RB-03', 3),
  ('Rice & Biryani', 'Chicken Dum Biryani', 'Hyderabadi-style chicken biryani', 34000, false, true, 'RB-04', 4),
  ('Rice & Biryani', 'Mutton Biryani', 'Slow-cooked mutton biryani', 42000, false, true, 'RB-05', 5),
  ('Desserts', 'Gulab Jamun (2 pcs)', 'Milk dumplings in rose syrup', 12000, true, true, 'DS-01', 1),
  ('Desserts', 'Rasmalai', 'Cottage cheese discs in saffron milk', 14000, true, true, 'DS-02', 2),
  ('Desserts', 'Kulfi Falooda', 'Malai kulfi with vermicelli and basil seeds', 16000, true, true, 'DS-03', 3),
  ('Desserts', 'Gajar Halwa', 'Seasonal carrot pudding', 15000, true, false, 'DS-04', 4),
  ('Beverages', 'Masala Chai', 'Spiced milk tea', 6000, true, true, 'BV-01', 1),
  ('Beverages', 'Filter Coffee', 'South Indian decoction coffee', 7000, true, true, 'BV-02', 2),
  ('Beverages', 'Sweet Lassi', 'Churned sweet yoghurt', 11000, true, true, 'BV-03', 3),
  ('Beverages', 'Mango Lassi', 'Alphonso mango and yoghurt', 13000, true, true, 'BV-04', 4),
  ('Beverages', 'Fresh Lime Soda', 'Sweet or salted', 9000, true, true, 'BV-05', 5),
  ('Beverages', 'Mineral Water (1L)', 'Packaged drinking water', 4000, true, true, 'BV-06', 6)
) as v (category, name, description, price, is_veg, is_available, sku, sort_order)
join public.menu_categories c
  on c.restaurant_id = 'a1000000-0000-4000-8000-000000000001' and c.name = v.category
on conflict (restaurant_id, category_id, name) do nothing;

-- ---------------------------------------------------------------------------
-- Spice Route Bistro: floor, customers, inventory
-- ---------------------------------------------------------------------------
insert into public.dining_tables (restaurant_id, label, area, capacity, sort_order)
select 'a1000000-0000-4000-8000-000000000001', v.label, v.area, v.capacity, v.sort_order
from (values
  ('T1', 'Main Hall', 2, 1), ('T2', 'Main Hall', 4, 2), ('T3', 'Main Hall', 4, 3), ('T4', 'Main Hall', 4, 4),
  ('T5', 'Main Hall', 6, 5), ('T6', 'Main Hall', 4, 6), ('T7', 'Main Hall', 2, 7), ('T8', 'Main Hall', 8, 8),
  ('R1', 'Terrace', 4, 9), ('R2', 'Terrace', 4, 10), ('R3', 'Terrace', 2, 11), ('R4', 'Terrace', 6, 12),
  ('P1', 'Private Dining', 12, 13)
) as v (label, area, capacity, sort_order)
on conflict (restaurant_id, label) do nothing;

insert into public.customers (restaurant_id, name, phone, email, notes)
select 'a1000000-0000-4000-8000-000000000001', v.name, v.phone, v.email, v.notes
from (values
  ('Neha Kapoor', '+919000000101', 'neha.kapoor@example.com', 'Prefers window seating'),
  ('Vikram Rao', '+919000000102', null, 'Allergic to peanuts'),
  ('Sneha Pillai', '+919000000103', 'sneha.pillai@example.com', null),
  ('Arjun Desai', '+919000000104', null, 'Regular Friday dinner, table for 4'),
  ('Fatima Sheikh', '+919000000105', 'fatima.sheikh@example.com', 'Jain food preference')
) as v (name, phone, email, notes)
on conflict (restaurant_id, phone) do nothing;

insert into public.inventory_items (restaurant_id, name, unit, quantity_on_hand, reorder_level)
select 'a1000000-0000-4000-8000-000000000001', v.name, v.unit, v.qty, v.reorder
from (values
  ('Paneer', 'kg', 12.000, 5.000),
  ('Chicken (boneless)', 'kg', 18.000, 8.000),
  ('Mutton', 'kg', 7.500, 5.000),
  ('Basmati Rice', 'kg', 40.000, 15.000),
  ('Butter', 'kg', 4.000, 6.000),
  ('Fresh Cream', 'l', 5.000, 3.000),
  ('Tomatoes', 'kg', 15.000, 10.000),
  ('Onions', 'kg', 25.000, 10.000),
  ('Wheat Flour (Atta)', 'kg', 30.000, 10.000),
  ('Milk', 'l', 20.000, 10.000),
  ('Cooking Oil', 'l', 18.000, 8.000)
) as v (name, unit, qty, reorder)
on conflict (restaurant_id, name) do nothing;

-- ---------------------------------------------------------------------------
-- Coastal Curry House (second tenant, used for isolation tests)
-- ---------------------------------------------------------------------------
insert into public.menu_categories (restaurant_id, name, description, sort_order) values
  ('b1000000-0000-4000-8000-000000000001', 'Kerala Specials', 'Coastal curries', 1),
  ('b1000000-0000-4000-8000-000000000001', 'Appams & Breads', 'Fresh breads', 2)
on conflict (restaurant_id, name) do nothing;

insert into public.menu_items (restaurant_id, category_id, name, description, price, is_veg, sku, sort_order)
select 'b1000000-0000-4000-8000-000000000001', c.id, v.name, v.description, v.price, v.is_veg, v.sku, v.sort_order
from (values
  ('Kerala Specials', 'Karimeen Pollichathu', 'Pearl spot fish in banana leaf', 52000, false, 'KS-01', 1),
  ('Kerala Specials', 'Prawn Moilee', 'Prawns in coconut milk curry', 48000, false, 'KS-02', 2),
  ('Kerala Specials', 'Vegetable Stew', 'Mixed vegetables in coconut milk', 24000, true, 'KS-03', 3),
  ('Appams & Breads', 'Appam (2 pcs)', 'Fermented rice hoppers', 8000, true, 'AB-01', 1),
  ('Appams & Breads', 'Malabar Parotta', 'Layered flatbread', 6000, true, 'AB-02', 2)
) as v (category, name, description, price, is_veg, sku, sort_order)
join public.menu_categories c
  on c.restaurant_id = 'b1000000-0000-4000-8000-000000000001' and c.name = v.category
on conflict (restaurant_id, category_id, name) do nothing;

insert into public.dining_tables (restaurant_id, label, area, capacity, sort_order) values
  ('b1000000-0000-4000-8000-000000000001', 'A1', 'Sea View', 4, 1),
  ('b1000000-0000-4000-8000-000000000001', 'A2', 'Sea View', 4, 2),
  ('b1000000-0000-4000-8000-000000000001', 'B1', 'Indoor', 6, 3)
on conflict (restaurant_id, label) do nothing;

commit;

select
  (select count(*) from auth.users where id::text like 'd0000000-0000-4000-8000-00000000000%') as demo_users,
  (select count(*) from public.restaurants) as restaurants,
  (select count(*) from public.restaurant_members) as memberships,
  (select count(*) from public.menu_items) as menu_items,
  (select count(*) from public.dining_tables) as tables,
  (select count(*) from public.customers) as customers,
  (select count(*) from public.inventory_items) as inventory_items;
