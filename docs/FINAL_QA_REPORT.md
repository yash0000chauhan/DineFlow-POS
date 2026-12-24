# DineFlow POS — Final QA Report

All results below were produced by commands executed on 2026-12-24 against Supabase project
`jkoccqlnzsbrbkpmmtug`. Nothing is reported that was not run.

## Automated tests

| Command                                          | Passed |  Failed | Skipped |
| ------------------------------------------------ | -----: | ------: | ------: |
| `npm run format:check`                           |  clean |       – |       – |
| `npm run typecheck`                              |  clean |       – |       – |
| `npm run lint`                                   |  clean |       – |       – |
| `npm test` (Vitest, 17 files)                    |    146 |       0 |       0 |
| `npm run build`                                  |   pass |       – |       – |
| `npm run test:integration` (7 files)             |     77 |       0 |       0 |
| `npm run test:e2e` (desktop 1440 + Pixel 7)      |    135 |       0 |      14 |
| `E2E_CROSS_BROWSER=1 … --project=webkit` (smoke) |      2 |       0 |       0 |
| `… --project=firefox` (smoke)                    |      0 | not run |       – |

**Skipped browser tests (14):** 13 tests change data (billing workflows, POS order workflows, table
and menu management, onboarding, settings) and run once on desktop only; the mobile cart-drawer
test only applies to the mobile project.

**Firefox:** the Firefox binary could not be launched in this macOS sandbox ("Operation not
permitted"), so Firefox support is not claimed.

## Critical workflows covered by executed browser tests

- Cashier: table → POS, multiple items, quantity change, preparation note, save, table occupied,
  send to kitchen; kitchen: ticket appears without prices, Preparing, Ready; cashier resumes, adds
  an item, a second ticket contains only the new item; checkout with 10% discount, 5% service
  charge and 5% tax (₹357.21), insufficient cash rejected, ₹500 cash → ₹142.79 change; invoice
  issued, PDF downloaded (`%PDF-`), print layout hides navigation, invoice history, table released,
  dashboard revenue and sales report both increase by exactly ₹357.21; kitchen marks served.
- Takeaway with UPI reference; paid ticket stays on the kitchen display until served.
- Delivery with customer details and card approval code; card numbers refused.
- Split cash + UPI; payments equal the total; table released.
- Blocked checkout explained for paid, cancelled and unsent orders.
- Waiter and kitchen denied checkout/invoices/reports; PDF and CSV routes return 403/404.
- Reports: on-screen totals and the exported CSV match `sales_report`.
- Keyboard-only checkout; no horizontal overflow on every page at 1440 px and Pixel 7, plus
  768/1280 px screenshot review.

## Financial reconciliation (executed)

- `tests/integration/billing.test.ts`: database totals equal `calculateBill` for flat, percent,
  100%, 12.5%, service charge 10% with tax 18%; 17 invalid inputs rejected with no invoice and no
  consumed number; 5 concurrent settlements → exactly one invoice; retries return the same invoice.
- `tests/integration/reports.test.ts`: report over 30 days of demo history equals raw invoice and
  payment sums (gross, discounts, net, service, tax, total, collected, methods, order types, trend,
  best sellers); ₹1,000 − 10% + 5% = ₹945 with ₹55 change from ₹1,000; a split bill is counted once.
- Unit: rounding order, CGST/SGST split reconciles, CSV values in exact rupees.

## Database

- Migrations: 13 local = 13 remote (`npm run db:migrations`).
- Advisors: no errors. Warnings: 11 RPCs callable by signed-in users (intentional; each checks
  membership and role inside), and `auth_leaked_password_protection` (Supabase dashboard setting).

## Security verification

- Kitchen staff: `unit_price`/`subtotal` selects, `*`, embedded selects, filters and ordering on
  those columns all fail with `42501`; amount functions return nothing; no invoices, payments,
  audit logs or dashboard money (`tests/integration/financial-access.test.ts`).
- Cross-restaurant reads and writes denied; direct writes to orders, lines, tables, invoices,
  payments and counters denied; invoices and payments immutable (integration tests).
- `npm audit`: 0 vulnerabilities. Git history (all commits) scanned for key, token and password
  patterns: none found; `.env.local` and Playwright session files are git-ignored.
- Demo passwords rotated (reviewer and private passwords differ); seeds refuse mismatched ids.

## Release verification (executed 2026-12-24)

Local re-check against a production build, before deployment:

| Command                     | Result                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| `npm run check`             | typecheck, lint clean; 146 unit tests passed                                                   |
| `npm run build`             | pass                                                                                           |
| `npm run test:integration`  | first run: 77 tests passed, billing `afterAll` timed out; rerun 77/77                          |
| `npm run test:e2e`          | first run: 133 passed, 2 failed (dashboard empty state); after test fix 135 passed, 14 skipped |
| WebKit smoke                | 2/2                                                                                            |
| `/onboarding` investigation | 103 loads, 0 failures, median 1062 ms, max 3559 ms; original 8×5 crawl 40/40                   |

The dashboard empty-state test now uses Coastal Curry House, which is seeded with no orders.
Spice Route can retain cancelled orders in Recent orders, which correctly hides “No orders yet”.

## Production smoke test

Executed 2026-12-24 against https://dineflow-pos-ten.vercel.app after Vercel production deploy.
Supabase project `jkoccqlnzsbrbkpmmtug`. Data-changing steps used the isolated QA restaurant.

| Check                            | Result                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| Public `/` redirects to `/login` | pass                                                                                    |
| `GET /api/health`                | 200, `supabase: reachable`                                                              |
| Reviewer manager login           | pass (`Good afternoon, Sneha`, The Urban Kitchen)                                       |
| Dashboard                        | pass; 4 open demo orders still present                                                  |
| Menu and food images             | pass; Paneer Tikka image loaded, 38 items                                               |
| QA POS + table Q2                | pass; order #464 sent, KOT 410                                                          |
| Kitchen ticket                   | pass; no prices; Preparing → Ready                                                      |
| Checkout cash                    | pass; payable ₹189.00, invoice `INV-000259`                                             |
| PDF invoice                      | pass; items, tax ₹9.00, total INR 189.00, cash 200.00, change 11.00, date includes 2026 |
| Reports and CSV                  | pass; CSV contains `INV-000259` with cash 189.00                                        |
| Mobile navigation                | pass at 390 px                                                                          |
| Logout                           | pass                                                                                    |
| Browser console / HTTP ≥400      | 0 recorded                                                                              |

The first smoke script marked the dashboard heading as failed because it checked visibility
immediately after navigation. A waiting recheck confirmed the heading. No production-only
application defect was found.

Auth Site URL is `https://dineflow-pos-ten.vercel.app`. Redirect URLs include
`https://dineflow-pos-ten.vercel.app/auth/callback` plus the local callback URLs.

## Bugs fixed in the final phase

- Kitchen staff could read order prices through the API (fixed with column grants and
  role-checked functions).
- Demo and QA seeds could overwrite passwords and reuse foreign ids (guards added).
- Overstated login copy ("GST billing", "instantly"); inconsistent GST/Tax labels.
- Today's empty dashboard now links to the last 30 days.

## Release acceptance audit (executed 2026-12-24)

See [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md). Production dine-in order #465 settled as
`INV-000260` for ₹519.75; dashboard, report and CSV increased by the same amount. Kitchen API
price reads remained denied. GitHub Actions on `93c1717` still fails at `npm run build`
because the public Supabase variables are not available as Actions secrets. `check` and
`format:check` pass on that commit.

## Remaining limitations

See README "Known limitations". No known critical or high-severity defects remain open; the
software is not guaranteed to be free of defects.
