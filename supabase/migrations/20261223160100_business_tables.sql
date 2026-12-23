-- DineFlow POS: business tables.
-- Child rows reference parents through composite (id, restaurant_id) foreign keys,
-- so a row can never point at another restaurant's data even if application code is wrong.

-- ---------------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------------
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, name),
  unique (id, restaurant_id)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text check (char_length(description) <= 500),
  price bigint not null check (price between 0 and 100000000),
  is_veg boolean not null default true,
  is_available boolean not null default true,
  sku text check (char_length(sku) <= 40),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, category_id, name),
  unique (id, restaurant_id),
  foreign key (category_id, restaurant_id) references public.menu_categories (id, restaurant_id) on delete restrict
);

create unique index menu_items_sku_key on public.menu_items (restaurant_id, sku) where sku is not null;
create index menu_items_category_idx on public.menu_items (restaurant_id, category_id, sort_order);

-- ---------------------------------------------------------------------------
-- Floor
-- ---------------------------------------------------------------------------
create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 20),
  area text not null default 'Main' check (char_length(btrim(area)) between 1 and 40),
  capacity integer not null default 4 check (capacity between 1 and 50),
  status public.table_status not null default 'available',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, label),
  unique (id, restaurant_id)
);

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text check (char_length(phone) <= 20),
  email text check (char_length(email) <= 254),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, phone),
  unique (id, restaurant_id)
);

-- ---------------------------------------------------------------------------
-- Orders and kitchen
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_number bigint not null check (order_number > 0),
  type public.order_type not null default 'dine_in',
  status public.order_status not null default 'open',
  table_id uuid,
  customer_id uuid,
  guests integer check (guests between 1 and 100),
  notes text check (char_length(notes) <= 500),
  cancel_reason text check (char_length(cancel_reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, order_number),
  unique (id, restaurant_id),
  foreign key (table_id, restaurant_id) references public.dining_tables (id, restaurant_id) on delete restrict,
  foreign key (customer_id, restaurant_id) references public.customers (id, restaurant_id) on delete restrict,
  check (status <> 'cancelled' or cancel_reason is not null)
);

create index orders_restaurant_created_idx on public.orders (restaurant_id, created_at desc);
create index orders_restaurant_status_idx on public.orders (restaurant_id, status);
create index orders_table_idx on public.orders (table_id) where table_id is not null;
create index orders_customer_idx on public.orders (customer_id) where customer_id is not null;

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_id uuid not null,
  menu_item_id uuid,
  item_name text not null check (char_length(item_name) between 1 and 120),
  unit_price bigint not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 999),
  notes text check (char_length(notes) <= 200),
  kitchen_status public.kitchen_status not null default 'pending',
  kot_number bigint,
  sent_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (order_id, restaurant_id) references public.orders (id, restaurant_id) on delete cascade,
  foreign key (menu_item_id, restaurant_id) references public.menu_items (id, restaurant_id) on delete restrict
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_kitchen_idx on public.order_items (restaurant_id, kitchen_status);
create index order_items_menu_item_idx on public.order_items (menu_item_id) where menu_item_id is not null;

-- ---------------------------------------------------------------------------
-- Billing (append-only: invoices are voided, payments are never edited)
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_id uuid not null,
  invoice_number text not null,
  sequence bigint not null check (sequence > 0),
  subtotal bigint not null check (subtotal >= 0),
  discount bigint not null default 0 check (discount >= 0 and discount <= subtotal),
  service_charge bigint not null default 0 check (service_charge >= 0),
  tax bigint not null default 0 check (tax >= 0),
  total bigint not null check (total >= 0),
  tax_rate_bps integer not null check (tax_rate_bps between 0 and 10000),
  service_charge_bps integer not null check (service_charge_bps between 0 and 10000),
  status public.invoice_status not null default 'issued',
  snapshot jsonb not null,
  issued_by uuid references auth.users (id) on delete set null,
  issued_at timestamptz not null default now(),
  void_reason text check (char_length(void_reason) <= 300),
  voided_by uuid references auth.users (id) on delete set null,
  voided_at timestamptz,
  unique (restaurant_id, invoice_number),
  unique (restaurant_id, sequence),
  unique (id, restaurant_id),
  foreign key (order_id, restaurant_id) references public.orders (id, restaurant_id) on delete restrict,
  check (total = subtotal - discount + service_charge + tax),
  check ((status = 'void') = (voided_at is not null and void_reason is not null))
);

create unique index invoices_one_issued_per_order on public.invoices (order_id) where status = 'issued';
create index invoices_restaurant_issued_idx on public.invoices (restaurant_id, issued_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  invoice_id uuid not null,
  method public.payment_method not null,
  amount bigint not null check (amount > 0),
  tendered bigint check (tendered >= amount),
  reference text check (char_length(reference) <= 80),
  received_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (invoice_id, restaurant_id) references public.invoices (id, restaurant_id) on delete restrict,
  check (tendered is null or method = 'cash')
);

create index payments_invoice_idx on public.payments (invoice_id);
create index payments_restaurant_created_idx on public.payments (restaurant_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unit text not null check (unit in ('kg', 'g', 'l', 'ml', 'pcs', 'dozen', 'pack')),
  quantity_on_hand numeric(12, 3) not null default 0 check (quantity_on_hand >= 0),
  reorder_level numeric(12, 3) not null default 0 check (reorder_level >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, name),
  unique (id, restaurant_id)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  inventory_item_id uuid not null,
  delta numeric(12, 3) not null check (delta <> 0),
  reason public.stock_movement_reason not null,
  note text check (char_length(note) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (inventory_item_id, restaurant_id) references public.inventory_items (id, restaurant_id) on delete restrict
);

create index stock_movements_item_idx on public.stock_movements (inventory_item_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Audit log (insert-only, written by triggers / security definer functions)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 60),
  entity_type text not null check (char_length(entity_type) between 1 and 60),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_restaurant_created_idx on public.audit_logs (restaurant_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger menu_categories_set_updated_at before update on public.menu_categories
for each row execute function private.set_updated_at();
create trigger menu_items_set_updated_at before update on public.menu_items
for each row execute function private.set_updated_at();
create trigger dining_tables_set_updated_at before update on public.dining_tables
for each row execute function private.set_updated_at();
create trigger customers_set_updated_at before update on public.customers
for each row execute function private.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
for each row execute function private.set_updated_at();
create trigger order_items_set_updated_at before update on public.order_items
for each row execute function private.set_updated_at();
create trigger inventory_items_set_updated_at before update on public.inventory_items
for each row execute function private.set_updated_at();
