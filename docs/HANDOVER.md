# DineFlow POS — Handover

Current state after **Phase 3 (POS, cart, tables, orders)**. Read `AGENTS.md`, `docs/PROGRESS.md`
and `docs/DATABASE.md` before continuing. Supabase project: `jkoccqlnzsbrbkpmmtug` only — use the
guarded `npm run db:*` scripts; never reset the remote database or delete demo data.

## Features implemented in Phase 3

| Area      | What works                                                                                                                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POS       | Menu search, category filter, photos, veg marks, sold-out blocking; cart with order type, table, guests, customer details, quantities 1–99, notes, remove, clear (confirmed), estimated GST and total; Send / Save / Hold; resume held or open orders |
| Cart      | Zustand in `sessionStorage`, scoped to user + restaurant, cleared on sign-out and restaurant switch; display-only prices                                                                                                                              |
| Tables    | Floor by area with live status from orders, order number, item count, value (permission-gated), held badge; create / edit / deactivate / restore (owner, manager); duplicate and occupied guards; filters                                             |
| Orders    | List with filters (search, date, status, type) and pagination; detail with lines, KOTs, kitchen state, estimated bill; resume, send to kitchen, cancel with reason, void sent line (owner, manager)                                                   |
| Integrity | Server prices every line; gapless order and KOT numbers; idempotent saves; one active order per table (DB index); finalized orders immutable; cancellations and voids audited; kitchen staff see no amounts                                           |

## Database migrations (applied)

- `supabase/migrations/20261224000000_pos_orders_tables.sql`
- `supabase/migrations/20261224000100_save_order_defaults.sql`

RPCs: `save_order`, `send_order_to_kitchen`, `cancel_order`, `cancel_order_item`. Errors are stable
codes mapped to UI text in `src/features/orders/errors.ts`. Details in `docs/DATABASE.md`.

## Files

- **New:** `src/features/pos/*` (cart logic, menu panel, cart panel, terminal), `src/features/tables/*`,
  `src/features/orders/*` (schemas, actions, queries, errors, toolbar, actions UI),
  `src/stores/cart-store.ts`, `src/lib/timezone.ts`, `src/app/(app)/{pos,tables,orders}/**`,
  `tests/integration/orders.test.ts`, `tests/e2e/{pos,tables}.spec.ts`, `tests/fixtures/qa-restaurant.ts`.
- **Changed:** `src/lib/auth/permissions.ts` (`orders:amounts`, `orders:void_sent`),
  `src/lib/modules.ts` (POS, tables, orders live), sign-out and restaurant switch clear the cart,
  `src/types/database.ts` (regenerated), `supabase/seed/urban_kitchen_seed.sql`, E2E auth setup and
  navigation/responsive tests.

## Test results (executed 2026-12-24)

| Suite                        | Result                    |
| ---------------------------- | ------------------------- |
| format, typecheck, lint      | clean                     |
| Unit (`npm test`)            | 122 passed (14 files)     |
| Build                        | pass                      |
| Integration                  | 54 passed (4 files)       |
| E2E (desktop 1440 + Pixel 7) | 97 passed, 8 skipped      |
| `db:advisors`                | no errors; known warnings |

## Bugs found and fixed

Delivery-details constraint vs. historical orders; PostgREST not finding `save_order` without
defaults; mobile cart sheet opening on desktop; mobile POS horizontal overflow (and a responsive test
that could not see it); "Not sent" shown for lines waiting in the kitchen; clipped Void column at
390 px; several test races. Details in `docs/PROGRESS.md`.

## Screenshots

`docs/screenshots/phase-3/`: POS (1440), cart sheet (390), tables (1440), orders (1440),
order detail (1440, 390, kitchen role).

## Remaining limitations

- Order type and table are fixed once an order exists.
- No kitchen display; kitchen status is not advanced in the UI yet.
- Billing, invoices and payments are not exposed; orders stay open until checkout exists.
- The four seeded live orders remain open.
- E2E data accumulates in the QA restaurant (cancelled orders, deactivated `E…` tables).
- `auth_leaked_password_protection` must be enabled in the Supabase dashboard.

## Next phase (Phase 4 — not started)

Kitchen display (Realtime, `set_kitchen_status`: waiting → preparing → ready → served), then
billing: `issue_invoice` with discount and service charge, `record_payment` with split payments and
change, table release on payment, invoice list, PDF (jsPDF), void with reason.
