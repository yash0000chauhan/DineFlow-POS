# DineFlow POS — Progress Log

Only results that were actually executed are recorded here.

## Phase 0 — Foundation ✅ (2026-12-23)

### Delivered

- Next.js 16.5.3 App Router, React 19.3.1, TypeScript 5.9 strict (+ `noUncheckedIndexedAccess`).
- Tailwind CSS 4.3 + shadcn/ui (Radix, Nova preset) with DineFlow brand tokens in `src/app/globals.css`;
  21 UI primitives installed. Geist Sans / Geist Mono.
- Dependencies: Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Zod 4, React Hook Form, Zustand 5,
  Recharts 3, Lucide, Sonner, jsPDF + autotable, date-fns.
- Foundation code: validated env access (`src/lib/env.ts`), browser/server Supabase clients,
  `ActionResult` type, integer-paise billing math (`src/lib/money.ts`), module registry that gates
  navigation (`src/lib/modules.ts`), `/api/health` endpoint, 404 and error boundaries, security headers.
- Tooling: ESLint 9 flat config (next core-web-vitals + typescript), Prettier with Tailwind plugin,
  Vitest 5 (jsdom + Testing Library), Playwright (desktop + Pixel 7 Chromium), GitHub Actions CI workflow.
- Persistent rules (`.cursor/rules/*.mdc`), `AGENTS.md`, README and all docs.
- Upgraded from the Next 15 scaffold to Next 16 to clear a high-severity PostCSS advisory; `npm audit`: 0 vulnerabilities.

### Verification (executed 2026-12-23)

| Check                  | Result                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run typecheck`    | pass, 0 errors                                                                                               |
| `npm run lint`         | pass, 0 problems                                                                                             |
| `npm test`             | 3 files, 16 tests passed                                                                                     |
| `npm run format:check` | pass                                                                                                         |
| `npm run build`        | pass; routes `/` (static), `/_not-found`, `/api/health` (dynamic)                                            |
| `npm run test:e2e`     | 6 passed (3 tests × desktop-chromium, mobile-chromium)                                                       |
| `npm run dev`          | `GET /` 200; `GET /api/health` 503 `{"checks":{"supabase":"not_configured"}}` (expected, no credentials yet) |
| Visual check           | Home page reviewed at 1280px and 390px; fixed Geist font not applying (font variables moved to `<html>`)     |

### Not yet verified

- GitHub Actions workflow has not run (no remote repository yet).
- Supabase connectivity: no project credentials configured.
- Vercel deployment: not set up.

## Phase 1 — Data, Auth, Roles, Shell, Settings ✅ (2026-12-23)

Target: Supabase project `dineflow-pos` (`jkoccqlnzsbrbkpmmtug`) only. Every remote command was
issued with an explicit `--remote=jkoccqlnzsbrbkpmmtug` or through `scripts/supabase-guard.mjs`.
No data was reset or deleted.

### Delivered

- **Database:** 6 migrations applied (schema for all P0/P1 tables, enums, composite tenant foreign
  keys, RLS on all 16 tables, column-level update grants, `private` auth helpers, audit triggers,
  profile triggers, `create_restaurant`, `accept_pending_invitations`, FK indexes). Types generated.
- **Auth:** Supabase email/password with `@supabase/ssr` cookies; `src/proxy.ts` refreshes sessions
  and protects routes; `/auth/callback` handles PKCE `code` and `token_hash` confirmation links;
  open-redirect-safe `next=`; local-scope sign-out.
- **Pages:** premium split-screen login and sign-up (with "check your email" state), onboarding,
  dashboard (live counts, team, billing setup, low stock), restaurant settings, access-denied state,
  loading skeleton.
- **Roles:** permission matrix in `src/lib/auth/permissions.ts` mirrored by RLS; `authorize()` guard in
  Server Actions; navigation filtered by role and module status.
- **Shell:** fixed sidebar on desktop, sheet navigation on tablet/mobile, header with restaurant
  switcher (multi-restaurant users) and account menu.
- **Demo data:** idempotent seed (`npm run db:seed`) with two restaurants and seven demo accounts;
  password read from `.env.local`, never committed.
- **Tooling:** guarded `db:*` scripts, Vitest integration config, Playwright setup project with
  per-role saved sessions, CI updated to run DB/E2E suites only when secrets exist.

### Verification (executed 2026-12-23)

| Check                                         | Result                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Supabase connectivity                         | CLI target confirmed `jkoccqlnzsbrbkpmmtug`; read-only inspection showed an empty project before migrating                  |
| `npm run db:push`                             | 6 migrations applied, no errors                                                                                             |
| RLS status query                              | RLS enabled on 16/16 public tables; `anon` select privilege false on all                                                    |
| `npm run db:seed`                             | 7 demo users, 2 restaurants, 45 menu items, 16 tables; re-run produced identical counts (idempotent)                        |
| Demo sign-in (supabase-js)                    | owner signs in; sees only Spice Route Bistro and 40 of 45 menu items                                                        |
| `npm run typecheck` / `lint` / `format:check` | pass, 0 errors, 0 problems                                                                                                  |
| `npm test`                                    | 8 files, 56 tests passed                                                                                                    |
| `npm run test:integration`                    | 16 tests passed (anon denial, cross-tenant read/write/FK isolation, role checks, write-protected billing tables, audit log) |
| `npm run build`                               | pass; proxy + 9 routes                                                                                                      |
| `npm run test:e2e`                            | 43 passed, 2 skipped by design (data-mutating tests run on desktop only) across setup, desktop-chromium and mobile-chromium |
| Visual check                                  | Login, dashboard (1440px, 820px, 412px), settings, access-denied reviewed                                                   |
| `npm run db:advisors`                         | only intentional findings remain (see docs/DATABASE.md) plus `auth_leaked_password_protection`                              |

### Bugs found and fixed during verification

- **Settings form rendered empty before hydration** (React Hook Form `register` sets values only on
  the client). An E2E run read the empty value and its cleanup saved `NULL` over the seeded receipt
  footer; the audit log showed the exact change. Fixed by rendering `defaultValue` server-side,
  hardening the test to wait for loaded values, and restoring the footer through the owner account.
- **Onboarding page had no heading** (card title rendered as a `div`); now an `<h1>`.
- **Slow first render after sign-in** (sequential profile query + duplicate `router.refresh()`):
  name now comes from the verified JWT claims (ES256, verified locally) and the duplicate render was
  removed.

### Known limitations / external configuration

- `auth_leaked_password_protection` is disabled on the project (Supabase Auth setting; available on
  paid plans). Not changed without approval.
- Supabase's built-in email sender is rate-limited (2/hour) and intended for testing; production
  sign-up confirmation needs custom SMTP.
- Before deploying, add the production URL to Supabase Auth site URL / redirect URLs.
- GitHub Actions and Vercel are not yet set up (no remote repository).

## Phase 1 completion audit ✅ (2026-12-23, 22:45 IST)

Scope: project `jkoccqlnzsbrbkpmmtug` only, via guarded CLI scripts and explicit
`--remote=jkoccqlnzsbrbkpmmtug` read-only queries. The Supabase MCP plugin is not used.

| Area                 | Evidence                                                                                                                   | Result                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Connectivity         | CLI target `dineflow-pos (jkoccqlnzsbrbkpmmtug)`; `/api/health` 200 `reachable`                                            | Pass                                    |
| Migrations           | `db:migrations`: 6/6 local = remote (`20261223160000` … `20261223160500`)                                                  | Pass                                    |
| Tables               | 16 public tables present                                                                                                   | Pass                                    |
| RLS                  | Enabled on 16/16; 36 policies; `anon` select false on all; `private` schema not usable by `anon`                           | Pass                                    |
| Functions / triggers | 9 functions (`SECURITY DEFINER`, `search_path=""`); 15 triggers incl. `on_auth_user_created`, audit triggers               | Pass                                    |
| Isolation            | 16/16 integration tests; UI isolation E2E (Coastal Curry House)                                                            | Pass                                    |
| Authentication       | 7/7 demo accounts sign in via supabase-js, each sees exactly 1 restaurant; login/logout/redirect E2E                       | Pass                                    |
| Sign-up              | Client and server validation E2E (no real submissions, to protect email reputation)                                        | Pass (confirmation email not exercised) |
| Onboarding           | Restaurant created through the UI for the QA account (owner membership + 3 counters in DB); later runs verify the redirect | Pass                                    |
| Roles                | Permission matrix unit tests; RLS role tests; kitchen/cashier denied, manager allowed E2E                                  | Pass                                    |
| Settings             | Validate, save, persist, DB check, restore via API; repeated 5× in a row                                                   | Pass                                    |
| Responsive shell     | E2E on 1440px and Pixel 7; screenshots at desktop, tablet, mobile; mobile sheet nav                                        | Pass                                    |
| Seed data            | Spice Route 8 cats / 40 items / 13 tables / 5 customers / 11 inventory / 5 staff; Coastal 2 / 5 / 3; idempotent            | Pass                                    |

Final test run (after fixes): unit 56/56 · integration 16/16 · E2E 43 passed, 2 skipped by design
(data-changing tests run on desktop only) · typecheck, lint, Prettier, build clean.

### Critical issue found and fixed during the audit

- **Settings data corruption via pre-hydration input.** The audit screenshot showed the receipt
  footer as `…applicable GST.Thank you! E2E check 1798045626878`. The audit log showed the E2E
  cleanup had typed into the server-rendered textarea before React hydrated; hydration merged the
  typed text with the existing value and the merged value was saved. A real user typing early on a
  slow device could hit the same race.
  - App: the settings form now renders inside a `fieldset` disabled until hydration
    (`useHydrated`, exposed as `data-hydrated` on the form).
  - Test: original value is read and restored through the database API as the owner (never via
    the UI), waits for the hydrated form, and asserts the saved value in the database.
  - Data: footer restored through the owner account (audited). Settings test then passed 5/5 in a
    row and the stored value stayed intact.
  - Follow-up visual fix: card spacing inside the new fieldset.

### Low-severity findings (not fixed in this audit)

- Trigger-only functions in `private` (`set_updated_at`, `audit_change`, `handle_new_user`,
  `sync_user_email`) retain the default PUBLIC execute grant. Not exploitable (`anon` has no usage
  on `private`; trigger functions cannot be invoked directly). A revoke migration was prepared but
  not applied because schema changes were out of scope for the audit; apply at the start of Phase 2.

### Security advisors (`db advisors --type security --level info`)

| Level | Finding                                                                             | Disposition                                      |
| ----- | ----------------------------------------------------------------------------------- | ------------------------------------------------ |
| WARN  | `authenticated_security_definer_function_executable` — `create_restaurant`          | Intentional: onboarding RPC, checks `auth.uid()` |
| WARN  | `authenticated_security_definer_function_executable` — `accept_pending_invitations` | Intentional: links verified email only           |
| WARN  | `auth_leaked_password_protection`                                                   | Dashboard setting; needs owner action            |
| INFO  | `rls_enabled_no_policy` — `counters`                                                | Intentional: functions only                      |

Performance: 10 `unindexed_foreign_keys` (all `created_by`-style references to `auth.users`,
intentional) and 14 `unused_index` (expected with no order/billing traffic yet).

## Phase 2 — Premium Dashboard and Menu Management ✅ (2026-12-23)

Target: `jkoccqlnzsbrbkpmmtug` only, via guarded scripts / explicit `--remote`. Nothing deleted
except test artifacts the tests themselves created (two test image uploads, see below).

### Delivered

- **Dashboard** (`/dashboard`): personalised header, date filter (Today / Yesterday / Last 7 days /
  Last 30 days, kept in the URL), KPIs (revenue, completed orders, average order value, table
  occupancy), Recharts revenue/orders trend, payment-method donut, best sellers with photos, recent
  orders, low stock, role-aware quick actions. All figures come from `dashboard_metrics`
  (Postgres, `SECURITY INVOKER`, restaurant time zone). Finance figures are returned only to
  owner/manager/cashier; kitchen and waiter see operations only. Empty states for no sales.
- **Menu** (`/menu`): categories (create, edit, display order, archive/restore), items (create, edit,
  price in paise, veg/non-veg marks, availability toggle, SKU, archive/restore), photo upload to
  Supabase Storage with type sniffing and a placeholder fallback, server-side search, category and
  status filters, grid/list views (all persisted in the URL), confirmation dialogs, toasts,
  skeletons, empty states. Read-only for cashier/waiter/kitchen.
- **Historical prices:** order lines and invoices store their own price snapshots; changing a menu
  price never rewrites them (integration-tested). Price/availability changes are audited.
- **Demo restaurant "The Urban Kitchen":** 6 categories, 38 items, each with an original
  AI-generated food photo (`public/images/menu`, no third-party licensing), 16 tables, 8 customers,
  10 inventory items, 5 staff accounts, and 30 days of generated transaction history (595 orders,
  591 invoices, 639 payments incl. split payments) for the dashboard.

### Database changes

- `20261223180000_menu_management_and_dashboard.sql`: revoked direct EXECUTE on trigger-only
  functions (Phase 1 low-severity finding); `menu_items.image_url` (checked to bundled paths or
  this project's `menu-images` bucket) and `archived_at`; column-level update grants on menu
  tables (rows can't move between restaurants); audit triggers on menu tables; `menu-images` public
  bucket (2 MB, JPEG/PNG/WebP) with insert/delete policies scoped to owner/manager of the folder's
  restaurant; `dashboard_metrics(restaurant_id, range)`.
- `20261223190000_menu_images_select_policy.sql`: SELECT policy so owners/managers can delete
  their images (see bug below).
- Data: `supabase/seed/urban_kitchen_seed.sql` (idempotent) and a one-off correction
  `supabase/seed/fixes/2026-12-23_renumber_urban_kitchen.sql` (updates only).

### Verification (executed 2026-12-23)

| Check                      | Result                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db:push`                  | 2 migrations applied; local = remote (8/8)                                                                                                                                                                                                                                                                                                                     |
| Seed                       | Urban Kitchen: 6 categories, 38 items, 38 with photo, 595 orders, 591 invoices, 639 payments; payments equal invoice totals for 591/591; re-run identical                                                                                                                                                                                                      |
| `npm run check`            | typecheck, lint clean; 11 files, 99 unit tests passed                                                                                                                                                                                                                                                                                                          |
| `npm run build`            | pass (`/dashboard`, `/menu` dynamic)                                                                                                                                                                                                                                                                                                                           |
| `npm run test:integration` | 3 files, 35 tests passed (dashboard figures recomputed from raw rows for 30d/7d/today, finance hidden from kitchen, cross-tenant 42501, invalid range 22023, price change leaves history intact and is audited, direct-API mutations denied for cashier/waiter/kitchen and other restaurants, column/URL guards, storage upload/delete permissions)            |
| `npm run test:e2e`         | 71 passed, 3 skipped by design (data-creating tests run on desktop only); includes menu CRUD, price change, availability, photo upload, archive, search/filter persistence after reload, read-only waiter view, image fallback, dashboard values equal to DB, date filter, kitchen finance hiding, empty states, no horizontal overflow on desktop and Pixel 7 |
| Visual review              | Dashboard, menu grid/list and item dialog at 1440, 1024 and 390 px; no console errors                                                                                                                                                                                                                                                                          |
| Post-test data             | Paneer Tikka price back to ₹329; Spice Route footer intact; no test images left in the Urban Kitchen folder                                                                                                                                                                                                                                                    |
| `db:advisors`              | Only the known intentional findings plus `auth_leaked_password_protection`                                                                                                                                                                                                                                                                                     |

### Bugs found and fixed during verification

- **Image deletes silently did nothing** (no SELECT policy on storage objects); integration test
  cleanup left 2 files. Added the scoped SELECT policy, removed the 2 test files, and made the
  test fail if cleanup doesn't remove every upload. Also affects managers deleting photos in prod.
- **Demo order and invoice numbers were not chronological** (GST requires sequential invoicing).
  Seed now visits times in order; existing demo rows renumbered by a recorded update-only script.
- **Dashboard layout at 1024 px** (best sellers and recent orders cramped) and **payment legend
  clipped at 1440 px**: grid now 2 columns on tablet, legend below the chart.
- **Menu "All" view ordered by item position only**, mixing categories; now ordered by category.
- Two test-only races (category chip navigation, sheet left open) fixed with explicit waits.

### Known limitations

- Demo transaction history is generated relative to the seed date; on later days "Today" shows the
  empty state until real orders are taken (Phase 3).
- The four "live" demo orders stay open until POS/billing exists (Phase 3–4).
- Uploaded photos that are replaced are not deleted automatically (orphans in the bucket);
  the E2E suite uploads one photo per run into the QA restaurant's folder.
- Menu E2E data accumulates (archived) in the dedicated QA restaurant only.
- `auth_leaked_password_protection` still requires enabling in the Supabase dashboard.

## Phase 3 — POS, Cart, Tables and Orders ✅ (2026-12-24)

Target: `jkoccqlnzsbrbkpmmtug` only, via guarded scripts / explicit `--remote`. No data deleted;
demo data preserved (4 live Urban Kitchen orders, prices, history). Handover: `docs/HANDOVER.md`.

### Delivered

- **POS** (`/pos`): menu with search, category chips, photos, veg marks and sold-out state; cart
  with order type (dine-in / takeaway / delivery), table picker, guests, customer details where
  the type needs them, quantity steppers (1–99), line notes, remove, clear with confirmation,
  subtotal, estimated GST and total. Actions: **Send to kitchen**, **Save**, **Hold**. Resuming an
  order shows lines already in the kitchen (read-only) separately from new lines. Mobile: a
  "View order" bar opens the cart as a bottom sheet. Billing/checkout is not exposed.
- **Cart persistence:** Zustand + `sessionStorage`, owned by `userId:restaurantId`; cleared on
  sign-out and restaurant switch; prices in the cart are display-only.
- **Tables** (`/tables`): floor grouped by area with capacity, live status derived from active
  orders, order number, item count, value (roles with `orders:amounts`), held badge, start/open
  order. Owners/managers create, edit, deactivate and restore; duplicate names and deactivating an
  occupied table are rejected. Search, area and status filters.
- **Orders** (`/orders`, `/orders/[id]`): list with number, type, table, staff, time, status,
  payment status and amount (permission-gated), search, date/status/type filters in the URL,
  pagination. Detail page with lines, kitchen state and KOT numbers, details, estimated bill,
  cancel reason; actions: resume in POS, send to kitchen, cancel with reason, void a sent line
  (owner/manager). Paid/cancelled orders are read-only.
- **Server-authoritative writes:** `save_order` prices every line from `menu_items`, numbers
  orders gaplessly, is idempotent per `client_request_id`, locks the table and enforces one active
  order per table (unique partial index); only new lines get KOT numbers. Cancelling food already in
  the kitchen needs an owner/manager. Cancellations and voids are audited.
- **Kitchen role:** sees orders and kitchen state without amounts, payment state or actions.

### Database changes

- `20261224000000_pos_orders_tables.sql`: order columns (`held_at`, `client_request_id`,
  `subtotal`, customer snapshot), dine-in/delivery constraints, one-active-order-per-table index,
  table status derived from orders (removed seeded reserved/cleaning states), column-level grants
  on `dining_tables`, occupied-table deactivation guard, table audit trigger, `save_order`,
  `send_order_to_kitchen`, `cancel_order`, `cancel_order_item`.
- `20261224000100_save_order_defaults.sql`: parameter defaults (PostgREST omits undefined args)
  and an explicit `type_required` error.
- Seed: Urban Kitchen seed no longer sets fake reserved/cleaning tables; recomputes subtotals.

### Verification (executed 2026-12-24)

| Check                      | Result                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db:push`                  | 2 migrations applied; local = remote (10/10)                                                                                                                                                                                                                                                                                                                     |
| format, typecheck, lint    | clean                                                                                                                                                                                                                                                                                                                                                            |
| `npm test`                 | 14 files, 122 tests passed                                                                                                                                                                                                                                                                                                                                       |
| `npm run build`            | pass (`/pos`, `/tables`, `/orders`, `/orders/[id]` dynamic)                                                                                                                                                                                                                                                                                                      |
| `npm run test:integration` | 4 files, 54 tests passed (19 new: DB pricing, type rules, quantities, unavailable/foreign items, idempotent retry, concurrent same-table requests, KOT only for new lines, hold/resume, cancel + audit, paid orders immutable, manager-only cancel, kitchen/cross-tenant denial, direct writes denied, occupied-table guard, price history, dashboard occupancy) |
| `npm run test:e2e`         | 97 passed, 8 skipped by design (data-creating workflows run on desktop only); 16 new Phase 3 tests: POS cart, dine-in/takeaway/delivery, hold/resume, send, cancel, kitchen view, finalized orders, filters/pagination, mobile sheet, table management, waiter read-only                                                                                         |
| Visual review              | POS, cart sheet, tables, orders, order detail at 1440 / 1024 / 390 px; no console errors; no horizontal overflow (asserted for `/pos`, `/tables`, `/orders`)                                                                                                                                                                                                     |
| Post-test data             | Urban Kitchen: 4 open orders, 4 occupied tables, Paneer Tikka ₹329; QA restaurant: 0 active orders                                                                                                                                                                                                                                                               |
| `db:advisors`              | No errors. Warnings: signed-in users can execute the order RPCs (intentional; each checks membership and role) and `auth_leaked_password_protection`                                                                                                                                                                                                             |

### Bugs found and fixed during verification

- Historical delivery orders violated the new delivery-details check (the backfill re-validates
  rows); the check now applies to POS-created orders only. The failed pushes rolled back cleanly.
- `save_order` was not found via PostgREST when optional arguments were omitted (PGRST202): added
  parameter defaults.
- Desktop validation errors opened the mobile cart sheet; the sheet now opens only below `lg`.
- Mobile POS overflowed horizontally (category chips widened the grid cell); the responsive test
  was strengthened because mobile Chrome had hidden the overflow by resizing the layout viewport.
- Order detail labelled lines waiting in the kitchen as "Not sent"; the Void column was clipped at
  390 px.
- Test-only: hooks in the mobile project cancelled desktop orders mid-test; cart helper clicked
  before the persisted cart hydrated; navigation expectations updated for the new modules.

### Known limitations

- Order type and table cannot be changed after an order is created (cancel and re-create).
- No kitchen display yet: kitchen status beyond "Waiting" is not advanced in the UI (Phase 4).
- Billing, invoices and payments are not exposed; orders stay open until checkout exists.
- The four seeded live orders remain open.
- E2E data accumulates in the QA restaurant only (cancelled orders, deactivated `E…` tables).
- `auth_leaked_password_protection` still requires enabling in the Supabase dashboard.

## Phase 4 — Billing, Payments, Invoices and Kitchen Display ✅ (2026-12-24)

Target: `jkoccqlnzsbrbkpmmtug` only. Demo restaurants untouched: The Urban Kitchen still has 591
invoices / 639 payments and its 4 live orders. Data-changing tests use the QA restaurant with
two new QA staff accounts (`qa.cashier`, `qa.kitchen`).

### Delivered

- **Checkout** (`/orders/[id]/checkout`, reached from the POS "Checkout"/"Send & checkout"
  button, order details and the "Bill" button on occupied tables): itemized summary, discount
  (none / percent / rupees, reason required), service charge and tax rows, prominent amount
  payable, payment method (cash with amount received, quick amounts and change; UPI and card with
  an optional reference), split payments across up to three methods, confirm button that blocks
  repeat submissions. Clear explanations when an order can't be billed (paid, cancelled, empty,
  items not yet sent). Success screen: invoice number, amount, methods, change, Download invoice,
  Print receipt, View invoice, Return to POS.
- **Payments are recorded, not processed.** No card or UPI charge is simulated; card numbers
  (13+ digits) are refused as references; no CVV/PIN fields exist.
- **Invoices** (`/invoices`, `/invoices/[id]`): search by invoice or order number, date and
  payment-method filters, pagination, invoice view (restaurant, GSTIN only when configured,
  order, staff, customer, lines, discount, tax, payments, footer), A4 PDF download
  (`/api/invoices/[id]/pdf`, jsPDF, multi-page, INR label) and a thermal-style print receipt
  (browser print; app shell hidden).
- **Kitchen display** (`/kitchen`): New / Preparing / Ready columns per KOT, table or order
  type, quantities, preparation notes, elapsed time, delayed highlight (15 min), one-step actions
  (Start preparing → Mark ready → Mark served), polling every 15 s plus refresh on focus/online and
  a Refresh button. Voided lines stay on their ticket marked "Voided"; cancelled tickets appear in
  a "Cancelled — don't prepare" strip for 15 minutes with Dismiss / Dismiss all. No prices.
- **Navigation:** Kitchen Display (owner, manager, kitchen) and Invoices (owner, manager, cashier)
  are now live.

### Financial rules

All amounts are integer paise, rates basis points. Order of calculation (identical in
`calculateBill` and `settle_order`): subtotal of non-cancelled line snapshots → discount
(`round(subtotal × bps / 10000)` or a flat amount ≤ subtotal) → service charge on the discounted
subtotal → tax on discounted subtotal + service charge → total. Each step rounds half-up to the
paisa; no rupee round-off. With a GSTIN, tax prints as CGST + SGST halves (odd paisa to CGST) that
add up exactly. A 100% discount issues an invoice with no payment due. Payments must add up
exactly to the total; cash may exceed its share (change is recorded).

### Database changes

- `20261224010000_billing_and_kitchen.sql`: `invoices.client_request_id` (unique per
  restaurant), immutability triggers on invoices and payments, `settle_order` (one transaction:
  lock order → idempotency check → state checks → authoritative totals → gapless invoice number →
  invoice with snapshot → payments validated row by row → order paid, table freed → audit) and
  `set_ticket_status` (forward-only kitchen transitions, kitchen/owner/manager only).
- Seed: `supabase/seed/qa_staff_seed.sql` (QA cashier and kitchen accounts for the QA
  restaurant); `npm run db:seed -- <file>` can now run a single seed file.

### Verification (executed 2026-12-24)

| Check                      | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db:push`                  | 1 migration applied; local = remote (11/11)                                                                                                                                                                                                                                                                                                                                                                                                                |
| format, typecheck, lint    | clean                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `npm test`                 | 16 files, 140 tests passed (new: billing order and rounding, discount limits, tax split, cash change, settlement schema, card-number guard, checkout logic, invoice model, 70-line multi-page PDF, kitchen transitions and delay rules)                                                                                                                                                                                                                    |
| `npm run build`            | pass (`/orders/[id]/checkout`, `/invoices`, `/invoices/[id]`, `/kitchen`, `/api/invoices/[id]/pdf`)                                                                                                                                                                                                                                                                                                                                                        |
| `npm run test:integration` | 5 files, 67 tests passed (13 new: TS/DB parity incl. service charge and 18% tax, 17 invalid inputs with rollback and no consumed invoice number, unsent/cancelled/paid rejection, idempotent retry, 5 competing settlements → exactly one, cross-restaurant and role denial, invoice/payment immutability, kitchen/waiter/other-restaurant invisibility, dashboard reconciliation with split payment, kitchen transitions incl. after payment)             |
| `npm run test:e2e`         | 122 passed, 14 skipped by design (data-changing tests run on desktop only). New: full cashier → kitchen → incremental KOT → discount → cash → invoice → PDF → history → print → table → dashboard workflow; takeaway/UPI; delivery/card with card-number refusal; split cash+UPI; blocked states; kitchen voids/cancellations/dismiss; role access (waiter, kitchen, cashier, PDF 403/404); keyboard checkout; no overflow on new pages (1440 and Pixel 7) |
| Visual review              | Checkout, success, invoice, receipt print, invoice list, kitchen display at 1440 / 1024 / 390 px; PDF pages rendered and inspected; no console errors                                                                                                                                                                                                                                                                                                      |
| `db:advisors`              | No errors. Warnings: signed-in users can execute the order/billing/kitchen RPCs (intentional; each re-checks membership and role) and `auth_leaked_password_protection`                                                                                                                                                                                                                                                                                    |

### Bugs found and fixed during verification

- Selected toggles (discount type, payment method, POS order type) were barely distinguishable;
  the outline toggle now shows an orange border and accent background when selected.
- The kitchen board was flooded by cancelled tickets after bursts of cancellations; they now sit
  in a separate dismissible strip for 15 minutes instead of filling the New column.
- Invoice and receipt dates lacked the year; the receipt printed the table as "TQ2".
- Split-payment method selector was shorter than the amount field (misaligned labels).
- Test-only: E2E suites cancelled each other's QA orders when running in parallel (cleanup is now
  scoped to the creating account); settled QA test orders left tickets on the QA kitchen display
  (cleanup now serves them); a locator matched both the invoice link and its PDF link.
- **Incident (corrected with approval):** the first QA staff seed reused two fixed user ids that
  already belonged to the Urban Kitchen owner and manager, adding them as cashier/kitchen of the
  QA restaurant and re-setting their passwords to the same demo password. The two membership rows
  were deleted with your approval and the seed now uses unused ids (`e0000000-…`).

### Known limitations

- Invoices can't be voided or refunded from the UI yet (the schema supports void; no workflow).
- Order lines saved in one request share a timestamp, so their order on the invoice snapshot is
  not guaranteed to match the cart order (amounts are unaffected).
- The kitchen display polls every 15 seconds rather than using Supabase Realtime.
- The PDF uses the built-in Helvetica font: non-Latin item names print as "?" and ₹ is shown as
  "INR"/"Rs.". The on-screen invoice and receipt render all characters.
- Kitchen staff can still read order line prices and order subtotals through the API, though the
  kitchen screens show none; invoices, payments and revenue are blocked by RLS.
- Each cashier discount needs a reason but there is no approval threshold.
- `auth_leaked_password_protection` still requires enabling in the Supabase dashboard.

## Phase 5 — Security hardening, reports, final acceptance ✅ (2026-12-24) · deployment ⏳

### Delivered

- **Security:** kitchen staff can no longer read order money through the API. Column grants on
  `orders`/`order_items` exclude `subtotal`/`unit_price`; `order_subtotals` and
  `order_line_prices` return amounts only to owner, manager, cashier and waiter;
  `dashboard_metrics` runs with definer rights (`20261224020000_restrict_order_amounts.sql`).
- **Seeds:** demo and QA seeds refuse fixed ids or emails that belong to other accounts, never
  reset existing passwords, and the QA seed verifies the QA owner, restaurant and memberships.
  Demo passwords rotated with approval into a reviewer password (4 Urban staff accounts) and a
  private password (owners, QA, other restaurants) via `npm run db:rotate-passwords -- --confirm`.
- **Sales reports** (`/reports`, `sales_report`, `/api/reports/sales` CSV): presets and custom
  range in the restaurant time zone; gross, discounts, net, service charge, tax, total billed,
  collected, order types, payment methods, best sellers, trend, transactions; formula-safe CSV.
- **UX:** honest login copy, consistent "Tax" labels, empty dashboard links to the last 30 days.
- **Tests:** financial-access and reports integration suites; acceptance workflow with service
  charge and report reconciliation; reports E2E; WebKit smoke tests (Firefox could not launch
  here).
- **Docs:** README, INTERVIEW_GUIDE, DEMO_SCRIPT, SUBMISSION, FINAL_QA_REPORT, final screenshots
  (`docs/screenshots/final`).

### Verification (executed 2026-12-24)

Unit 146/146 (17 files) · integration 77/77 (7 files) · E2E 135 passed, 14 skipped by design ·
WebKit smoke 2/2 · build, typecheck, lint, format clean · migrations 13/13 · advisors no errors ·
`npm audit` 0 vulnerabilities · git history secret scan clean. Details in
`docs/FINAL_QA_REPORT.md`.

### Remaining

- GitHub remote and Vercel deployment need your repository URL and Vercel import (in progress).
- `auth_leaked_password_protection` must be enabled in the Supabase dashboard (may require a paid
  plan).

## Independent QA stop ✅ (2026-12-24, 09:23 IST)

Independent QA against `f1f05a6` was stopped on request. No application code changed. Full
suites were not re-run. Details, including the unreproduced `/onboarding` timeout and the
unconfirmed save/reload workflow FAIL, are in `docs/HANDOVER.md`.
