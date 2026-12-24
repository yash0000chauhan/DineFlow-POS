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

## Production smoke test

**PRODUCTION_SMOKE**

## Bugs fixed in the final phase

- Kitchen staff could read order prices through the API (fixed with column grants and
  role-checked functions).
- Demo and QA seeds could overwrite passwords and reuse foreign ids (guards added).
- Overstated login copy ("GST billing", "instantly"); inconsistent GST/Tax labels.
- Today's empty dashboard now links to the last 30 days.

## Remaining limitations

See README "Known limitations". No known critical or high-severity defects remain open; the
software is not guaranteed to be free of defects.
