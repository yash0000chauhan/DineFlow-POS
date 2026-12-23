# DineFlow POS — Database

Supabase Postgres 17, project `dineflow-pos` (`jkoccqlnzsbrbkpmmtug`). Migrations in
`supabase/migrations/` are the source of truth; types are generated into `src/types/database.ts`.

**Status:** all tables, RLS, helpers, onboarding (Phase 1), menu images, archiving and dashboard analytics (Phase 2), order/table workflows (Phase 3), and billing, invoices and kitchen transitions (Phase 4) are migrated.
Inventory workflow functions follow in Phase 6.

## Migrations

| File                                               | Contents                                                                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261223160000_core_tenancy.sql`                  | `private` schema, enums, `restaurants`, `profiles`, `restaurant_members`, `restaurant_invitations`, `counters`, auth helpers                                        |
| `20261223160100_business_tables.sql`               | menu, floor, customers, orders, order items, invoices, payments, inventory, stock movements, audit log                                                              |
| `20261223160200_functions_and_audit.sql`           | new-user profile trigger, audit trigger, `create_restaurant`, `accept_pending_invitations`                                                                          |
| `20261223160300_rls_policies.sql`                  | privileges (anon revoked, column-level update grants), RLS on every table, policies                                                                                 |
| `20261223160400_foreign_key_indexes.sql`           | indexes covering composite tenant foreign keys                                                                                                                      |
| `20261223160500_profile_email_and_roster.sql`      | read-only `profiles.email` synced from `auth.users`, members → profiles FK                                                                                          |
| `20261223180000_menu_management_and_dashboard.sql` | trigger-function EXECUTE revoked; `menu_items.image_url`/`archived_at`; menu column grants and audit triggers; `menu-images` bucket + policies; `dashboard_metrics` |
| `20261223190000_menu_images_select_policy.sql`     | SELECT policy on menu images (required for deletes)                                                                                                                 |
| `20261224000000_pos_orders_tables.sql`             | order columns (held, request id, subtotal, customer snapshot), one active order per table, table status from orders, table grants/guard/audit, order RPCs           |
| `20261224000100_save_order_defaults.sql`           | `save_order` parameter defaults and `type_required` error                                                                                                           |
| `20261224010000_billing_and_kitchen.sql`           | `invoices.client_request_id`, invoice/payment immutability triggers, `settle_order`, `set_ticket_status`                                                            |

Apply with `npm run db:push -- --yes` (guarded: refuses unless the CLI link matches `SUPABASE_PROJECT_REF`).

## Principles

- **Multi-tenant by `restaurant_id`.** Every business row carries it; RLS restricts rows to active members.
- **Tenant-safe references.** Children reference parents through composite `(id, restaurant_id)` foreign keys, so a row can never point at another restaurant's data even if application code is wrong (verified by an integration test).
- **Money in integer minor units** (`bigint` paise); rates in basis points (`integer`, 500 = 5%).
- **Snapshots for history.** Order items and invoices copy names, prices and rates at the time of sale.
- **Append-only financial records.** Clients have no insert/update/delete privilege on `invoices`, `payments`, `counters` or `audit_logs`; writes happen only in `SECURITY DEFINER` functions.
- **Atomic workflows in Postgres functions** for anything touching more than one row or money.

## Enums

| Enum                    | Values                                       |
| ----------------------- | -------------------------------------------- |
| `member_role`           | owner, manager, cashier, waiter, kitchen     |
| `table_status`          | available, occupied, reserved, cleaning      |
| `order_type`            | dine_in, takeaway, delivery                  |
| `order_status`          | open, billed, paid, cancelled                |
| `kitchen_status`        | pending, preparing, ready, served, cancelled |
| `invoice_status`        | issued, void                                 |
| `payment_method`        | cash, card, upi, other                       |
| `counter_kind`          | order, invoice, kot                          |
| `stock_movement_reason` | purchase, usage, wastage, adjustment         |

## Tables

| Table                    | Key columns and constraints                                                                                                                                                                                                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `restaurants`            | name, legal_name, gstin (GSTIN regex), phone, email, address, currency (ISO), timezone, tax_rate_bps, service_charge_bps, invoice_prefix (`^[A-Z0-9-]{1,10}$`), receipt_footer, created_by                                                                                                                                                             |
| `profiles`               | id → auth.users, full_name, phone, email (synced from auth, not client-writable)                                                                                                                                                                                                                                                                       |
| `restaurant_members`     | restaurant_id, user_id → profiles, role, is_active · unique(restaurant_id, user_id)                                                                                                                                                                                                                                                                    |
| `restaurant_invitations` | restaurant_id, email (lower-case), role ≠ owner, invited_by, accepted_at/by                                                                                                                                                                                                                                                                            |
| `counters`               | (restaurant_id, kind) → last_value; gapless numbering under row lock                                                                                                                                                                                                                                                                                   |
| `menu_categories`        | name unique per restaurant, sort_order, is_active                                                                                                                                                                                                                                                                                                      |
| `menu_items`             | category (composite FK), name, price 0–₹10,00,000, is_veg, is_available, sku unique per restaurant                                                                                                                                                                                                                                                     |
| `dining_tables`          | label unique per restaurant, area, capacity 1–50, status (maintained by order functions), is_active (cannot deactivate while occupied)                                                                                                                                                                                                                 |
| `customers`              | name, phone unique per restaurant, email, notes                                                                                                                                                                                                                                                                                                        |
| `orders`                 | order_number unique per restaurant, type, status, table/customer (composite FKs), guests, subtotal, held_at, client_request_id (unique per restaurant), customer snapshot; dine-in needs a table; one open/billed order per table; cancel_reason required when cancelled                                                                               |
| `order_items`            | item_name/unit_price snapshot, quantity 1–999, kitchen_status, kot_number, sent/ready/served timestamps                                                                                                                                                                                                                                                |
| `invoices`               | invoice_number + sequence unique per restaurant, `total = subtotal − discount + service_charge + tax`, rate snapshots, snapshot jsonb (restaurant, order, staff, lines, discount), client_request_id unique per restaurant, one issued invoice per order, void requires reason; financial columns can never change and rows can't be deleted (trigger) |
| `payments`               | invoice (composite FK), method, amount > 0, tendered (cash only, ≥ amount), reference ≤ 40 chars and never a card number; no update or delete (trigger)                                                                                                                                                                                                |
| `inventory_items`        | name unique per restaurant, unit, quantity_on_hand ≥ 0, reorder_level                                                                                                                                                                                                                                                                                  |
| `stock_movements`        | item (composite FK), delta ≠ 0, reason, note                                                                                                                                                                                                                                                                                                           |
| `audit_logs`             | restaurant, actor, action (`table.op`), entity, metadata (field-level diff for updates)                                                                                                                                                                                                                                                                |

## Authorization helpers (`private` schema, not exposed over the API)

`SECURITY DEFINER`, `search_path = ''`, and each answers only about the calling user:

- `private.is_member(restaurant_id)` — active membership for `auth.uid()`.
- `private.has_role(restaurant_id, roles member_role[])`.
- `private.shares_restaurant(user_id)` — caller and user belong to a common restaurant.

## Row Level Security

| Data                                                        | Read                    | Write (directly through the API)                                       |
| ----------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------- |
| restaurants                                                 | members                 | update: owner, manager (only settings columns are granted)             |
| profiles                                                    | self + co-workers       | update own full_name/phone                                             |
| restaurant_members                                          | members                 | owners update/remove _other_ members (role, is_active only)            |
| restaurant_invitations                                      | owner, manager          | owner/manager create and revoke; only owners may invite managers       |
| counters                                                    | —                       | — (functions only)                                                     |
| menu_categories, menu_items, dining_tables, inventory_items | members                 | owner, manager                                                         |
| customers                                                   | members                 | create/update: owner, manager, cashier, waiter; delete: owner, manager |
| orders, order_items, stock_movements                        | members                 | — (order functions below; stock functions in Phase 6)                  |
| invoices, payments                                          | owner, manager, cashier | — (`settle_order` only)                                                |
| audit_logs                                                  | owner, manager          | — (triggers only)                                                      |

`anon` has no table privileges at all. RLS policies mirror `src/lib/auth/permissions.ts`.

Menu tables only grant `update` on content columns, so `restaurant_id` and ids can never change.
`menu_items.image_url` must be a bundled `/images/menu/*.jpg` path or a `menu-images` bucket URL.

**Storage (`menu-images`, public read via URL, 2 MB, JPEG/PNG/WebP):** objects live under
`<restaurant_id>/<uuid>.<ext>`. Insert, select and delete are allowed only to owners and managers of
the restaurant named by the folder (`private.storage_restaurant_id(name)`); the Server Action
also sniffs file bytes before uploading.

## Functions (RPC)

| Function                                                                                           | Status | Purpose                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_restaurant(name, phone, address, gstin, tax_rate_bps, currency)`                           | Done   | Atomically creates restaurant, owner membership and counters; max 10 owned restaurants                                                                                                                                                                                                                                                              |
| `dashboard_metrics(restaurant_id, range)`                                                          | Done   | `SECURITY INVOKER` analytics in the restaurant time zone (`today`, `yesterday`, `7d`, `30d`): revenue, invoices, AOV, completed/open orders, occupancy, trend, top items, payment methods, recent orders. Finance fields are null unless owner/manager/cashier; non-members get 42501                                                               |
| `accept_pending_invitations()`                                                                     | Done   | Links the caller (verified email only) to restaurants that invited them; called after sign-in                                                                                                                                                                                                                                                       |
| `save_order(restaurant, order?, request_id, type, table, guests, customer…, notes, lines, action)` | Done   | Create or update an open order (`save` / `hold` / `send`): prices from the menu, gapless numbering, idempotent per request id, table lock, one active order per table, KOT for new lines only. Errors are stable codes (`table_occupied`, `item_unavailable`, `order_finalized`, …)                                                                 |
| `send_order_to_kitchen(order)` / `cancel_order(order, reason)` / `cancel_order_item(item, reason)` | Done   | Ticket unsent lines; cancel with reason (owner/manager once food is in the kitchen), frees the table; void a sent line (owner/manager). Audited                                                                                                                                                                                                     |
| `set_ticket_status(order, kot_number, status)`                                                     | Done   | Kitchen display: moves one KOT forward (pending → preparing → ready → served); owner, manager, kitchen; rejected for cancelled orders; independent of payment                                                                                                                                                                                       |
| `settle_order(order, request_id, discount, discount_reason, payments)`                             | Done   | Atomic checkout: locks the order, returns the existing invoice for a retried request id, rejects paid/cancelled/unsent/empty orders, computes totals like `calculateBill`, issues a gapless invoice with snapshot, records validated payments (must sum to the total), closes the order, frees the table, audits. Any failure rolls everything back |

## Triggers

| Trigger                                                                         | Effect                                                     |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `on_auth_user_created`                                                          | creates `profiles` row (name from sign-up metadata, email) |
| `on_auth_user_email_updated`                                                    | keeps `profiles.email` in sync                             |
| `*_set_updated_at`                                                              | maintains `updated_at`                                     |
| `restaurants_audit`, `restaurant_members_audit`, `restaurant_invitations_audit` | write `audit_logs` with actor and field-level diff         |

## Demo data

`npm run db:seed` runs `supabase/seed/demo_seed.sql` and `supabase/seed/urban_kitchen_seed.sql`
(idempotent: fixed ids, `ON CONFLICT`, never deletes). **The Urban Kitchen** is the primary demo:
6 categories, 38 items with photos, 16 tables, 5 staff accounts and 30 days of transaction history
generated once (chronological order and invoice numbers, totals following `src/lib/money.ts`). It creates Spice Route Bistro (8 categories, 40 items, 13 tables, 5 customers, 11 inventory
items, 5 staff accounts), Coastal Curry House as a second tenant, and a QA account with no restaurant
for the onboarding test. `supabase/seed/qa_staff_seed.sql` adds QA cashier and kitchen accounts
to that QA restaurant for billing and kitchen tests. Demo passwords come from `DEMO_PASSWORD` in `.env.local` (never committed).

## Advisor status (`npm run db:advisors`)

Remaining findings are intentional: the onboarding and order RPCs are callable by signed-in users by
design (they check `auth.uid()` internally); `counters` has RLS with no policies (functions only);
foreign keys to `auth.users` (`created_by`, …) are unindexed because users are rarely deleted.
`auth_leaked_password_protection` is a dashboard setting (see PROGRESS.md).
