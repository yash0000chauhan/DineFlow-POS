-- QA staff for billing and kitchen tests in the QA restaurant (owned by qa.onboarding), so
-- data-changing tests never touch the demo restaurants. Idempotent: fixed ids + ON CONFLICT.
-- Run through `npm run db:seed -- supabase/seed/qa_staff_seed.sql`. Existing passwords are never
-- changed; the run is refused if any fixed id, email or membership looks unexpected.

begin;

create temp table seed_users (
  id uuid primary key, email text not null, full_name text not null, password text not null
) on commit drop;
insert into seed_users values
  ('e0000000-0000-4000-8000-000000000001', 'qa.cashier@dineflow.example.com', 'QA Cashier', '__DEMO_PRIVATE_PASSWORD__'),
  ('e0000000-0000-4000-8000-000000000002', 'qa.kitchen@dineflow.example.com', 'QA Kitchen', '__DEMO_PRIVATE_PASSWORD__');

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

-- The QA owner must exist, own exactly one "QA Onboarding Kitchen", and the QA staff must not
-- belong to any other restaurant.
do $$
begin
  if not exists (
    select 1 from auth.users
    where id = 'd0000000-0000-4000-8000-000000000007' and email = 'qa.onboarding@dineflow.example.com'
  ) then
    raise exception 'Seed refused: QA owner account not found';
  end if;
  if (
    select count(*) from public.restaurant_members m
    join public.restaurants r on r.id = m.restaurant_id
    where m.user_id = 'd0000000-0000-4000-8000-000000000007' and m.role = 'owner'
      and r.name = 'QA Onboarding Kitchen'
  ) <> 1 then
    raise exception 'Seed refused: expected exactly one QA Onboarding Kitchen owned by the QA owner';
  end if;
  if exists (
    select 1 from public.restaurant_members m
    join seed_users s on s.id = m.user_id
    join public.restaurants r on r.id = m.restaurant_id
    where r.name <> 'QA Onboarding Kitchen'
  ) then
    raise exception 'Seed refused: QA staff already belong to another restaurant';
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
  join public.restaurants r on r.id = m.restaurant_id
  where m.user_id = 'd0000000-0000-4000-8000-000000000007' and m.role = 'owner'
    and r.name = 'QA Onboarding Kitchen'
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
