# DineFlow POS — Interview Guide

Short, code-based answers for the technical interview. Paths are relative to the repository root.

## 1. Project overview

A multi-restaurant billing system: POS (`src/features/pos`), tables (`src/features/tables`),
orders (`src/features/orders`), kitchen display (`src/features/kitchen`), checkout and invoices
(`src/features/billing`), menu, dashboard, sales reports (`src/features/reports`) and settings.
Five roles (owner, manager, cashier, waiter, kitchen). Everything shown comes from the database;
payments are recorded, not processed.

## 2. Why Next.js

One deployable unit with server-side data access. Server Components read through
`features/*/queries.ts`; mutations are Server Actions in `features/*/actions.ts`, so validation and
authorization run on the server next to the data. Route handlers cover file downloads
(`src/app/api/invoices/[id]/pdf/route.ts`, `src/app/api/reports/sales/route.ts`). `src/proxy.ts`
(Next 16's middleware) refreshes the session and redirects signed-out users.

## 3. Why Supabase

Postgres with Row Level Security, Auth with cookie sessions (`@supabase/ssr`) and Storage for menu
photos, all on a managed free tier. Business rules that must be atomic live in SQL functions in
`supabase/migrations`, and RLS stays the final authority even if application code has a bug.

## 4. Architecture

`src/app` holds thin routes; each module is a vertical slice in `src/features/<module>`. The flow
for a write: client form → Server Action → `parseInput(schema)` (`src/lib/validation.ts`) →
`authorize(permission)` (`src/lib/auth/session.ts`) → RPC with the user's JWT → `revalidatePath`
→ `ActionResult` (`src/lib/action-result.ts`). The service-role key is never used by the app.

## 5. Database schema

Migrations in `supabase/migrations` (13 files). Core tables: `restaurants`, `restaurant_members`,
`menu_categories`, `menu_items`, `dining_tables`, `orders`, `order_items`, `invoices`, `payments`,
`counters`, `audit_logs`, plus customers and inventory. Order lines copy the item name and price
(snapshot); invoices store a JSON snapshot of restaurant, order, staff, lines and discount.
See `docs/DATABASE.md`.

## 6. Multi-tenant isolation

Every business row has `restaurant_id`. Child tables reference parents with composite
`(id, restaurant_id)` foreign keys, so a line can't point at another restaurant's order even by
mistake. RLS policies use `private.is_member(restaurant_id)`.

## 7. Row Level Security

Enabled on every table; `anon` has no privileges. Read policies use `private.is_member`, write
policies `private.has_role(restaurant_id, roles[])` (SECURITY DEFINER, `search_path = ''`).
RLS filters rows, not columns, so `20261224020000_restrict_order_amounts.sql` replaces the
table-wide SELECT on `orders`/`order_items` with column grants that leave out `subtotal` and
`unit_price`; amounts come from `order_subtotals` / `order_line_prices`, which check the role.

## 8. Role-based authorization

The matrix is `src/lib/auth/permissions.ts` (`can(role, permission)`); navigation comes from
`src/lib/modules.ts`. Each Server Action calls `authorize(...)`, and each database function
re-checks with `private.has_role` (e.g. `settle_order` allows owner/manager/cashier,
`set_ticket_status` owner/manager/kitchen, `sales_report` owner/manager).

## 9. Server-side validation

Zod schemas are shared by forms and actions (`features/*/schemas.ts`). Examples:
`saveOrderSchema` (no prices accepted from the client), `settleSchema` (integer paise, at most three
payments, distinct methods, references that look like card numbers rejected), route handlers
validate UUIDs and date ranges. The database validates again and raises stable error codes
(`invalid_discount`, `payment_mismatch`, …) mapped to plain messages in
`src/features/billing/errors.ts`.

## 10. Integer paise

`src/lib/money.ts` keeps every amount as integer paise. `parseMajorToMinor` parses typed rupees
with string arithmetic; formatting divides only for display. Postgres columns are `bigint`.

## 11. Basis points

Rates are integers (500 = 5%). `applyBps(amount, bps) = Math.round(amount × bps / 10000)`; SQL uses
`round(amount * bps / 10000)`. All values are non-negative, so both round half-up identically.

## 12. Atomic settlement

`public.settle_order` (`20261224010000_billing_and_kitchen.sql`) does, in one transaction: lock the
order (`FOR UPDATE`), check the role, check idempotency, reject paid/cancelled/unsent/empty orders,
recompute totals from line snapshots, take a gapless invoice number from `counters`, insert the
invoice with its snapshot, insert payments, mark the order paid, free the table and audit.

## 13. Rollback

Payments are validated row by row after the invoice insert; any `raise exception` aborts the
transaction, so nothing — including the invoice number — is kept. The integration test
"rejects invalid input without issuing an invoice or consuming a number"
(`tests/integration/billing.test.ts`) tries 17 invalid inputs and then shows the next invoice uses
the next sequence number.

## 14. Idempotency

The checkout form creates one `requestId` per attempt and reuses it on retries
(`src/features/billing/components/checkout-form.tsx`). `invoices.client_request_id` is unique per
restaurant; a retry returns the existing invoice with `duplicate: true` (same for `save_order` and
`orders.client_request_id`).

## 15. Duplicate invoice prevention

Three layers: the row lock on the order, the status check (`order_settled`), and the unique partial
index `invoices_one_issued_per_order`.

## 16. Concurrent checkout

Tested with real competing requests: five parallel `settle_order` calls with different request ids
produce exactly one invoice and four `order_settled` errors; three parallel calls with the same id
all return the same invoice (`billing.test.ts`, "duplicate and concurrent settlement").

## 17. Historical immutability

Triggers `invoices_immutable` and `payments_immutable` reject updates of financial columns and all
deletes. Invoices render from their own row and snapshot (`src/features/billing/invoice-model.ts`),
so later menu, price or restaurant changes don't alter them (tested in billing and menu tests).

## 18. Kitchen workflow

`save_order` with `send` (or `send_order_to_kitchen`) gives all unsent lines one KOT number from
`counters`; later sends ticket only new lines. `src/features/kitchen/queries.ts` groups lines by
order and KOT without prices; `set_ticket_status` moves a ticket one step
(pending → preparing → ready → served). Payment doesn't change kitchen state. The board polls every
15 s; cancelled tickets show in a separate, dismissible strip.

## 19. Split payments

Up to three payment rows (distinct methods) per invoice; their sum must equal the total exactly.
Cash rows may record `tendered`, so change is stored. Reports and the dashboard sum invoices for
revenue, so a split bill is counted once.

## 20. Dashboard and reports

`dashboard_metrics` (range presets, restaurant time zone, money only for finance roles) and
`sales_report` (`20261224030000_sales_report.sql`): gross, discounts, net, service charge, tax,
total billed, payments collected, order types, methods, best sellers from invoice snapshots,
trend. `tests/integration/reports.test.ts` recomputes these from raw invoices and payments.

## 21. Testing strategy

- Unit (Vitest): money, schemas, checkout logic, invoice model, PDF content, CSV escaping, ranges.
- Integration (`tests/integration`): real Supabase with real accounts — RLS, column privileges,
  order and billing functions, concurrency, rollback, reports reconciliation.
- E2E (Playwright, desktop and Pixel 7): full cashier → kitchen → checkout → invoice → PDF →
  dashboard/report workflow, role access, responsive overflow, keyboard checkout; WebKit smoke.
- Data-changing tests run in an isolated QA restaurant with QA accounts.

## 22. Deployment

Vercel builds the Next.js app; Supabase hosts Postgres/Auth/Storage. Only the public URL and
publishable key are configured on Vercel. Migrations are applied with guarded scripts
(`scripts/supabase-remote.mjs`) that refuse any project other than `SUPABASE_PROJECT_REF`.

## 23–24. Important bugs and fixes

| Bug                                                          | Fix                                                                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Kitchen staff could read order prices through the API        | Column grants + role-checked amount functions; tests prove `42501`                  |
| A QA seed reused fixed ids of real demo users                | Seeds now refuse id/email mismatches and never reset passwords; incident documented |
| Storage deletes silently did nothing (no SELECT policy)      | Added scoped policy; test fails if cleanup leaves files                             |
| Historical delivery orders violated a new constraint         | Constraint applies to POS-created orders only                                       |
| PostgREST couldn't find `save_order` without optional args   | Parameter defaults migration                                                        |
| Mobile POS overflowed horizontally (hidden by mobile Chrome) | `min-w-0`; responsive test compares against device width                            |
| Kitchen board flooded by cancelled tickets                   | Separate dismissible strip, 15-minute window                                        |
| Line labelled "Not sent" while waiting in kitchen            | Label uses `sent_at`                                                                |
| Parallel E2E suites cancelled each other's QA orders         | Cleanup scoped to the creating account                                              |

## 25. Remaining limitations

No payment gateway (by design), no refunds/credit notes/invoice void UI, kitchen polling rather than
Realtime, Latin-only PDF font, invoice line order not guaranteed to match cart order, Firefox not
tested, planned modules (inventory movements, customers, staff invitations, audit viewer) not built.

## 26. Future improvements

Invoice void and credit notes with audit, Supabase Realtime for the kitchen, an embedded Unicode
font in PDFs, a line position column, discount approval thresholds, staff invitation UI,
inventory deduction on sale, and a dedicated reviewer restaurant reset job.

## 27. Responsible AI-assisted development

AI assistance was used for implementation speed under explicit rules (`AGENTS.md`,
`.cursor/rules/*.mdc`): no fake data or features, never claim a test passed without running it,
guarded scripts for the single allowed Supabase project, approval before consequential data or
credential changes. Every financial and security claim is backed by an executed test; the one data
incident (seed id collision) was disclosed, reverted with approval and prevented by a guard.
