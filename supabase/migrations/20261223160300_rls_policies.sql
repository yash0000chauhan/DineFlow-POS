-- DineFlow POS: Row Level Security and privileges.
-- Every table is tenant-scoped through private.is_member / private.has_role.
-- Tables without a write policy can only be changed through SECURITY DEFINER functions.

-- ---------------------------------------------------------------------------
-- Privileges: anon gets nothing; authenticated gets only what policies allow.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon, public;

-- Column-level update grants: identity and ownership columns are never client-writable.
revoke update on public.restaurants from authenticated;
grant update (
  name, legal_name, gstin, phone, email, address, currency, timezone,
  tax_rate_bps, service_charge_bps, invoice_prefix, receipt_footer
) on public.restaurants to authenticated;

revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

revoke update on public.restaurant_members from authenticated;
grant update (role, is_active) on public.restaurant_members to authenticated;

revoke insert, update, delete on public.counters from authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke insert, update, delete on public.invoices from authenticated;
revoke insert, update, delete on public.payments from authenticated;
revoke update, delete on public.stock_movements from authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.restaurants enable row level security;
alter table public.profiles enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.restaurant_invitations enable row level security;
alter table public.counters enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.dining_tables enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.inventory_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_logs enable row level security;

-- ---------------------------------------------------------------------------
-- Restaurants
-- ---------------------------------------------------------------------------
create policy "members read their restaurant" on public.restaurants
for select to authenticated
using (private.is_member(id));

create policy "owners and managers update settings" on public.restaurants
for update to authenticated
using (private.has_role(id, array['owner', 'manager']::public.member_role[]))
with check (private.has_role(id, array['owner', 'manager']::public.member_role[]));

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create policy "users read own and co-worker profiles" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or private.shares_restaurant(id));

create policy "users update own profile" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Membership
-- ---------------------------------------------------------------------------
create policy "members read restaurant roster" on public.restaurant_members
for select to authenticated
using (private.is_member(restaurant_id));

create policy "owners change other members" on public.restaurant_members
for update to authenticated
using (
  private.has_role(restaurant_id, array['owner']::public.member_role[])
  and user_id <> (select auth.uid())
)
with check (
  private.has_role(restaurant_id, array['owner']::public.member_role[])
  and user_id <> (select auth.uid())
);

create policy "owners remove other members" on public.restaurant_members
for delete to authenticated
using (
  private.has_role(restaurant_id, array['owner']::public.member_role[])
  and user_id <> (select auth.uid())
);

create policy "owners and managers read invitations" on public.restaurant_invitations
for select to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));

create policy "owners and managers create invitations" on public.restaurant_invitations
for insert to authenticated
with check (
  private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[])
  and invited_by = (select auth.uid())
  and accepted_at is null
  and accepted_by is null
  and (role <> 'manager' or private.has_role(restaurant_id, array['owner']::public.member_role[]))
);

create policy "owners and managers revoke invitations" on public.restaurant_invitations
for delete to authenticated
using (
  private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[])
  and accepted_at is null
);

-- counters: no policies (functions only).

-- ---------------------------------------------------------------------------
-- Menu, floor, inventory: members read, owners/managers write
-- ---------------------------------------------------------------------------
create policy "members read categories" on public.menu_categories
for select to authenticated using (private.is_member(restaurant_id));
create policy "managers insert categories" on public.menu_categories
for insert to authenticated with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers update categories" on public.menu_categories
for update to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]))
with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers delete categories" on public.menu_categories
for delete to authenticated using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));

create policy "members read menu items" on public.menu_items
for select to authenticated using (private.is_member(restaurant_id));
create policy "managers insert menu items" on public.menu_items
for insert to authenticated with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers update menu items" on public.menu_items
for update to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]))
with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers delete menu items" on public.menu_items
for delete to authenticated using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));

create policy "members read tables" on public.dining_tables
for select to authenticated using (private.is_member(restaurant_id));
create policy "managers insert tables" on public.dining_tables
for insert to authenticated with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers update tables" on public.dining_tables
for update to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]))
with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers delete tables" on public.dining_tables
for delete to authenticated using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));

create policy "members read inventory" on public.inventory_items
for select to authenticated using (private.is_member(restaurant_id));
create policy "managers insert inventory" on public.inventory_items
for insert to authenticated with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers update inventory" on public.inventory_items
for update to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]))
with check (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
create policy "managers delete inventory" on public.inventory_items
for delete to authenticated using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));

create policy "members read stock movements" on public.stock_movements
for select to authenticated using (private.is_member(restaurant_id));

-- ---------------------------------------------------------------------------
-- Customers: front-of-house can create and edit, managers delete
-- ---------------------------------------------------------------------------
create policy "members read customers" on public.customers
for select to authenticated using (private.is_member(restaurant_id));
create policy "front of house insert customers" on public.customers
for insert to authenticated
with check (private.has_role(restaurant_id, array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]));
create policy "front of house update customers" on public.customers
for update to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]))
with check (private.has_role(restaurant_id, array['owner', 'manager', 'cashier', 'waiter']::public.member_role[]));
create policy "managers delete customers" on public.customers
for delete to authenticated using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));

-- ---------------------------------------------------------------------------
-- Orders: read by members; writes go through workflow functions (Phase 3)
-- ---------------------------------------------------------------------------
create policy "members read orders" on public.orders
for select to authenticated using (private.is_member(restaurant_id));

create policy "members read order items" on public.order_items
for select to authenticated using (private.is_member(restaurant_id));

-- ---------------------------------------------------------------------------
-- Billing: cash-handling roles read; writes only via functions (Phase 4)
-- ---------------------------------------------------------------------------
create policy "billing roles read invoices" on public.invoices
for select to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager', 'cashier']::public.member_role[]));

create policy "billing roles read payments" on public.payments
for select to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager', 'cashier']::public.member_role[]));

-- ---------------------------------------------------------------------------
-- Audit log: owners and managers read; nobody writes directly
-- ---------------------------------------------------------------------------
create policy "owners and managers read audit log" on public.audit_logs
for select to authenticated
using (private.has_role(restaurant_id, array['owner', 'manager']::public.member_role[]));
