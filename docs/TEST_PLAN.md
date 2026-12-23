# DineFlow POS — Test Plan

## Layers

| Layer          | Tool                                                                                   | Location            | Runs in                                             |
| -------------- | -------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------- |
| Static         | TypeScript strict, ESLint, Prettier                                                    | —                   | `npm run check`, CI                                 |
| Unit           | Vitest (jsdom)                                                                         | `src/**/*.test.ts`  | `npm test`, CI                                      |
| Database / RLS | Vitest (node) + supabase-js signed in as real demo users                               | `tests/integration` | `npm run test:integration`, CI when secrets present |
| End-to-end     | Playwright: `setup` (one UI sign-in per role, saved sessions), desktop 1440px, Pixel 7 | `tests/e2e`         | `npm run test:e2e`, CI when secrets present         |

Integration and E2E suites run against the real Supabase project with seeded demo data — no mocks.
Tests that change shared data restore it in `finally` blocks and run on one project only.

## Critical workflows (E2E)

| ID      | Workflow                                                                                                                    | Phase | Status  |
| ------- | --------------------------------------------------------------------------------------------------------------------------- | ----- | ------- |
| E2E-00  | Root redirect, protected routes keep `next`, 404 for signed-in users, health + security headers                             | 0–1   | Passing |
| E2E-01  | Sign in (wrong password, validation, `next` redirect), sign out                                                             | 1     | Passing |
| E2E-02  | Sign-up validation without creating accounts; onboarding creates a restaurant                                               | 1     | Passing |
| E2E-03  | Settings: validation, save, persistence across reload                                                                       | 1     | Passing |
| E2E-04  | Roles: kitchen/cashier denied settings, manager allowed, role-filtered navigation                                           | 1     | Passing |
| E2E-05  | Tenant isolation in the UI (second restaurant sees only its data)                                                           | 1     | Passing |
| E2E-06  | Menu category + item CRUD, price change, availability, photo upload, archive, search/filters                                | 2     | Passing |
| E2E-06b | Dashboard: values equal DB, date filter persistence, finance hidden from kitchen, empty states, no overflow at 1440/Pixel 7 | 2     | Passing |
| E2E-07  | Tables: create, duplicate rejected, edit, search, deactivate/restore; waiter read-only                                      | 3     | Passing |
| E2E-08  | POS: search/filter, sold-out blocked, cart edit/notes/persistence, dine-in/takeaway/delivery, hold/resume, send, cancel     | 3     | Passing |
| E2E-08b | Orders: kitchen sees no amounts/actions, paid orders read-only, pagination and type filter, mobile cart sheet               | 3     | Passing |
| E2E-08c | Kitchen display: ticket appears, preparing → ready → served, incremental KOT, voids and cancellations, no prices            | 4     | Passing |
| E2E-09  | Checkout: discount, tax, cash change, UPI, card (card numbers refused), split, invoice, PDF, print, history, blocked states | 4     | Passing |
| E2E-09b | Billing access: waiter/kitchen denied checkout and invoices, PDF 403/404, keyboard-operable checkout                        | 4     | Passing |
| E2E-10  | Dashboard and reports reflect the settled order                                                                             | 5     | Planned |

Sign-up never submits to Supabase in automated tests: confirmation emails to fake addresses would
bounce and can get the project's email sending restricted.

## Database / RLS tests (`tests/integration/rls.test.ts`)

- Anonymous: no table reads, cannot call onboarding RPCs.
- Isolation: each owner sees only their restaurant; menu/tables/customers/inventory never include
  foreign rows; cross-tenant update affects 0 rows; cross-tenant insert denied (42501); item cannot
  reference another tenant's category (composite FK, 23503); profiles outside the restaurant hidden.
- Roles: owner/manager may update settings, cashier/waiter/kitchen may not; non-managers cannot create
  menu categories; identity columns not writable; owners cannot change their own membership;
  invoices and counters not writable/readable directly; audit log records changes and is hidden
  from non-managers.

## Order workflow tests (`tests/integration/orders.test.ts`)

DB prices and staff identity, type rules, quantity and availability checks, idempotent retries,
concurrent requests for one table, KOT only for new lines, hold/resume, cancel with reason and
audit, finalized orders immutable, manager-only cancel after send, kitchen and cross-tenant denial,
direct table writes denied, occupied-table guard, price history, dashboard occupancy. Mutating
tests use the QA restaurant and cancel what they create.

## Billing tests (`tests/integration/billing.test.ts`)

TS/DB calculation parity (flat, percent, 100%, service charge, 18% tax), 17 invalid inputs that
must roll back without consuming an invoice number, unsent/cancelled/paid rejection, idempotent
retries, 5 competing settlements (exactly one wins), same-request races, immutability of invoices
and payments, role and cross-restaurant denial, invoice/payment invisibility for kitchen, waiters
and other restaurants, dashboard reconciliation with split payments, kitchen transitions.

## Unit coverage

- `src/lib/money.ts`: discount types, rounding, validation.
- Zod schemas: auth (login, sign-up) and restaurant (onboarding, settings, percent → basis points, GSTIN).
- Permission matrix and role-filtered navigation.
- Open-redirect protection (`safeNextPath`).
- Time-zone-aware greeting and start-of-day.
- Cart operations and estimates, order input schema, orders URL builder.
- Billing order and rounding, tax split, cash change, settlement schema, checkout logic, invoice
  model, multi-page PDF content, kitchen transitions and delay rules.

## Manual QA checklist (per phase)

Responsive at 375 / 768 / 1280 px · keyboard navigation · loading, empty and error states · toast on
every mutation.

## Reporting

Real command output summaries are recorded in `docs/PROGRESS.md`. No result is recorded unless it
was executed.
