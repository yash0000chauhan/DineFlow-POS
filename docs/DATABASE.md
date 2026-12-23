# DineFlow POS — Database Design

Supabase Postgres. Migrations live in `supabase/migrations/` and are the source of truth.
Status: **designed, not yet migrated** (Phase 1 creates the schema).

## Principles

- **Multi-tenant by `restaurant_id`.** Every business table carries `restaurant_id`; RLS restricts rows to members of that restaurant.
- **Money in integer minor units** (`bigint` paise); rates in basis points (`integer`, 500 = 5%).
- **Snapshots for history.** Order items and invoices copy names, prices and tax rates at the time of sale, so menu edits never rewrite past bills.
- **Append-only financial records.** Invoices are voided, never deleted; payments are never updated or deleted.
- **Atomic workflows in Postgres functions** (RPC) for anything touching more than one row or money.
- `id uuid primary key default gen_random_uuid()`, `created_at timestamptz default now()`, `updated_at` maintained by trigger.

## Enums

| Enum             | Values                                       |
| ---------------- | -------------------------------------------- |
| `member_role`    | owner, manager, cashier, waiter, kitchen     |
| `table_status`   | available, occupied, reserved, cleaning      |
| `order_type`     | dine_in, takeaway, delivery                  |
| `order_status`   | open, billed, paid, cancelled                |
| `kitchen_status` | pending, preparing, ready, served, cancelled |
| `invoice_status` | issued, void                                 |
| `payment_method` | cash, card, upi, other                       |

## Tables

### Tenancy & people

| Table                    | Key columns                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `restaurants`            | name, legal_name, gstin, address, phone, email, currency (default INR), timezone, tax_rate_bps, service_charge_bps, invoice_prefix, receipt_footer |
| `profiles`               | id → auth.users, full_name, phone                                                                                                                  |
| `restaurant_members`     | restaurant_id, user_id, role, is_active · unique(restaurant_id, user_id)                                                                           |
| `restaurant_invitations` | restaurant_id, email, role, invited_by, accepted_at · unique(restaurant_id, email)                                                                 |

Staff onboarding without a service-role key: an owner/manager creates an invitation; when that person signs up or logs in, `accept_pending_invitations()` links them as a member.

### Menu & floor

| Table             | Key columns                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `menu_categories` | restaurant_id, name, sort_order, is_active                                                  |
| `menu_items`      | restaurant_id, category_id, name, description, price, is_veg, is_available, sku, sort_order |
| `dining_tables`   | restaurant_id, label, area, capacity, status, sort_order · unique(restaurant_id, label)     |

### Orders & kitchen

| Table         | Key columns                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `orders`      | restaurant_id, order_number (per-restaurant sequence), type, status, table_id?, customer_id?, guests, notes, created_by, closed_at           |
| `order_items` | restaurant_id, order_id, menu_item_id, item_name (snapshot), unit_price (snapshot), quantity > 0, notes, kitchen_status, kot_number, sent_at |

The kitchen display reads `order_items` where `kitchen_status in (pending, preparing, ready)` via Supabase Realtime.

### Billing

| Table      | Key columns                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `invoices` | restaurant_id, order_id (unique where status = issued), invoice_number (unique per restaurant), subtotal, discount, service_charge, tax, total, status, issued_by, issued_at, void_reason, voided_by, snapshot jsonb (lines + restaurant header) |
| `payments` | restaurant_id, invoice_id, method, amount > 0, reference, received_by, created_at                                                                                                                                                                |
| `counters` | restaurant_id, kind (order / invoice), last_value — gapless numbering, row-locked inside functions                                                                                                                                               |

### P1 modules

| Table             | Key columns                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `customers`       | restaurant_id, name, phone, email, notes · unique(restaurant_id, phone)                               |
| `inventory_items` | restaurant_id, name, unit, quantity_on_hand numeric, reorder_level                                    |
| `stock_movements` | restaurant_id, inventory_item_id, delta, reason (purchase / usage / wastage / adjustment), created_by |
| `audit_logs`      | restaurant_id, actor_id, action, entity_type, entity_id, metadata jsonb, created_at — insert-only     |

## Row Level Security

Helper functions (`security definer`, `search_path = ''`):

- `is_member(restaurant_id)` — active membership for `auth.uid()`.
- `has_role(restaurant_id, roles member_role[])`.

| Data                   | Read                    | Write                                                                            |
| ---------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| restaurants / settings | members                 | owner, manager                                                                   |
| members, invitations   | owner, manager          | owner (manager can invite non-owner roles)                                       |
| menu, tables           | members                 | owner, manager (waiter/cashier may update table status)                          |
| orders, order_items    | members                 | owner, manager, cashier, waiter; kitchen updates `kitchen_status` only (via RPC) |
| invoices, payments     | owner, manager, cashier | via RPC only; no direct insert/update/delete                                     |
| inventory              | members                 | owner, manager                                                                   |
| audit_logs             | owner, manager          | insert via RPC/trigger only                                                      |

## Functions (RPC)

| Function                                                | Purpose                                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `create_restaurant(name, …)`                            | Onboarding: creates restaurant + counters, makes caller owner                               |
| `accept_pending_invitations()`                          | Links signed-in user to restaurants that invited their email                                |
| `place_order(…)` / `add_order_items(…)`                 | Validates items are available, snapshots price, occupies the table                          |
| `send_to_kitchen(order_id)`                             | Assigns next KOT number to pending unsent items                                             |
| `set_kitchen_status(item_id, status)`                   | Enforces valid transitions (pending → preparing → ready → served)                           |
| `issue_invoice(order_id, discount)`                     | Computes totals server-side, allocates invoice number, snapshots lines, sets order `billed` |
| `record_payment(invoice_id, method, amount, reference)` | Rejects overpayment; when fully paid marks order `paid` and frees the table                 |
| `void_invoice(invoice_id, reason)`                      | Owner/manager only, writes audit log, reopens order                                         |

The TypeScript `calculateBill` in `src/lib/money.ts` mirrors `issue_invoice` for live previews; the database result is authoritative, and a parity test guards drift.

## Indexes

`(restaurant_id, created_at desc)` on orders, invoices, payments, audit_logs; `(restaurant_id, kitchen_status)` on order_items; `(restaurant_id, category_id, sort_order)` on menu_items.
