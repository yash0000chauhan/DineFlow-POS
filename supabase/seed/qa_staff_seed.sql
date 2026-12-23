-- QA staff for billing and kitchen tests in the QA restaurant (owned by qa.onboarding), so
-- data-changing tests never touch the demo restaurants. Idempotent: fixed ids + ON CONFLICT.
-- Run through `npm run db:seed -- supabase/seed/qa_staff_seed.sql`.

begin;

with qa_users (id, email, full_name) as (
  values
    ('e0000000-0000-4000-8000-000000000001'::uuid, 'qa.cashier@dineflow.example.com', 'QA Cashier'),
    ('e0000000-0000-4000-8000-000000000002'::uuid, 'qa.kitchen@dineflow.example.com', 'QA Kitchen')
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('__DEMO_PASSWORD__', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name), now(), now(),
  '', '', '', ''
from qa_users u
on conflict (id) do update
set encrypted_password = excluded.encrypted_password,
    email_confirmed_at = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at),
    updated_at = now();

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select
  u.id, u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  now(), now(), now()
from auth.users u
where u.id in ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')
on conflict (provider_id, provider) do nothing;

insert into public.profiles (id, full_name)
select u.id, u.raw_user_meta_data ->> 'full_name'
from auth.users u
where u.id in ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')
on conflict (id) do nothing;

insert into public.restaurant_members (restaurant_id, user_id, role)
select qa.restaurant_id, staff.id, staff.role::public.member_role
from (
  select m.restaurant_id from public.restaurant_members m
  where m.user_id = 'd0000000-0000-4000-8000-000000000007' and m.role = 'owner'
  order by m.created_at
  limit 1
) qa
cross join (values
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'cashier'),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'kitchen')
) as staff (id, role)
on conflict (restaurant_id, user_id) do update set role = excluded.role, is_active = true;

commit;

select u.email, m.role, r.name as restaurant
from public.restaurant_members m
join auth.users u on u.id = m.user_id
join public.restaurants r on r.id = m.restaurant_id
where m.user_id in ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002');
