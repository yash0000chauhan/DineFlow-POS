-- DineFlow POS: tenancy core (enums, restaurants, profiles, membership, helpers)

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'manager', 'cashier', 'waiter', 'kitchen');
create type public.table_status as enum ('available', 'occupied', 'reserved', 'cleaning');
create type public.order_type as enum ('dine_in', 'takeaway', 'delivery');
create type public.order_status as enum ('open', 'billed', 'paid', 'cancelled');
create type public.kitchen_status as enum ('pending', 'preparing', 'ready', 'served', 'cancelled');
create type public.invoice_status as enum ('issued', 'void');
create type public.payment_method as enum ('cash', 'card', 'upi', 'other');
create type public.counter_kind as enum ('order', 'invoice', 'kot');
create type public.stock_movement_reason as enum ('purchase', 'usage', 'wastage', 'adjustment');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Restaurants (tenants)
-- ---------------------------------------------------------------------------
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  legal_name text check (char_length(legal_name) <= 160),
  gstin text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  phone text check (char_length(phone) <= 20),
  email text check (char_length(email) <= 254),
  address text check (char_length(address) <= 500),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'Asia/Kolkata' check (char_length(timezone) between 1 and 64),
  tax_rate_bps integer not null default 500 check (tax_rate_bps between 0 and 10000),
  service_charge_bps integer not null default 0 check (service_charge_bps between 0 and 10000),
  invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Z0-9-]{1,10}$'),
  receipt_footer text check (char_length(receipt_footer) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger restaurants_set_updated_at
before update on public.restaurants
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Membership and invitations
-- ---------------------------------------------------------------------------
create table public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create index restaurant_members_user_id_idx on public.restaurant_members (user_id);

create trigger restaurant_members_set_updated_at
before update on public.restaurant_members
for each row execute function private.set_updated_at();

create table public.restaurant_invitations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  role public.member_role not null check (role <> 'owner'),
  invited_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (restaurant_id, email)
);

create index restaurant_invitations_email_idx on public.restaurant_invitations (email) where accepted_at is null;

-- Gapless per-restaurant numbering; rows are locked inside numbering functions.
create table public.counters (
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  kind public.counter_kind not null,
  last_value bigint not null default 0 check (last_value >= 0),
  primary key (restaurant_id, kind)
);

-- ---------------------------------------------------------------------------
-- Authorization helpers. SECURITY DEFINER so policies on restaurant_members do
-- not recurse; each one only ever answers about the calling user.
-- ---------------------------------------------------------------------------
create function private.is_member(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.restaurant_members m
    where m.restaurant_id = p_restaurant_id
      and m.user_id = (select auth.uid())
      and m.is_active
  );
$$;

create function private.has_role(p_restaurant_id uuid, p_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.restaurant_members m
    where m.restaurant_id = p_restaurant_id
      and m.user_id = (select auth.uid())
      and m.is_active
      and m.role = any (p_roles)
  );
$$;

create function private.shares_restaurant(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.restaurant_members mine
    join public.restaurant_members theirs on theirs.restaurant_id = mine.restaurant_id
    where mine.user_id = (select auth.uid())
      and mine.is_active
      and theirs.user_id = p_user_id
  );
$$;

revoke all on function private.is_member(uuid) from public;
revoke all on function private.has_role(uuid, public.member_role[]) from public;
revoke all on function private.shares_restaurant(uuid) from public;
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.has_role(uuid, public.member_role[]) to authenticated;
grant execute on function private.shares_restaurant(uuid) to authenticated;
