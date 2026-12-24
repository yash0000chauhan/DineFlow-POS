# DineFlow POS — Handover

Current state after **Phase 5 (security hardening, sales reports, final acceptance)**. Final
documentation: `README.md`, `docs/SUBMISSION.md`, `docs/FINAL_QA_REPORT.md`,
`docs/INTERVIEW_GUIDE.md`, `docs/DEMO_SCRIPT.md`. Read `AGENTS.md`, `docs/PROGRESS.md` and
`docs/DATABASE.md` before continuing. Supabase project: `jkoccqlnzsbrbkpmmtug` only — use the
guarded `npm run db:*` scripts; never reset the remote database or delete demo data.

## What works

| Area      | Features                                                                                                                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POS       | Menu, cart, dine-in/takeaway/delivery, save, hold, send to kitchen, **Checkout / Send & checkout**                                                                                             |
| Tables    | Live floor, table management, **Bill** button on occupied tables                                                                                                                               |
| Orders    | List, filters, detail, resume, cancel, void sent items, **Checkout** and **View invoice** links                                                                                                |
| Checkout  | Discount (percent or rupees, with reason), service charge, tax (CGST/SGST with a GSTIN), cash with change, UPI/card with reference, split payments, blocked-state explanations, success screen |
| Invoices  | History with search, date and method filters, pagination; invoice view; A4 PDF; thermal-style print receipt                                                                                    |
| Kitchen   | New / Preparing / Ready board per KOT, notes, elapsed time, delay highlight, one-step actions, 15 s polling, cancelled strip with dismiss                                                      |
| Dashboard | Revenue, orders, AOV, payment methods, best sellers, recent orders and occupancy update from real settlements                                                                                  |
| Reports   | `/reports` with presets/custom range, breakdown, methods, order types, best sellers, trend, transactions, CSV export (owner, manager)                                                          |

Payments are **recorded** (cash, UPI, card), never processed; no card data, CVV or PIN is
collected, and references that look like card numbers are refused.

## Financial rules

Integer paise, basis-point rates. Subtotal (line snapshots) → discount → service charge on the
discounted subtotal → tax on discounted subtotal + service charge → total; each step rounds
half-up to the paisa (`calculateBill` in `src/lib/money.ts` and `settle_order` are identical and
parity-tested). CGST/SGST halves come from `splitTax` and always add up to the tax. Payments must
sum exactly to the total.

## Database

Migrations applied: 11 (local = remote). Phase 4 added
`supabase/migrations/20261224010000_billing_and_kitchen.sql`:

- `settle_order` — single transaction with row lock, idempotency (`invoices.client_request_id`),
  authoritative totals, gapless invoice number, snapshot, payments, order/table update, audit.
- `set_ticket_status` — forward-only kitchen transitions.
- Triggers make issued invoices and payments immutable.

Seed `supabase/seed/qa_staff_seed.sql` adds `qa.cashier@` and `qa.kitchen@dineflow.example.com`
(password `DEMO_PASSWORD`) to the QA restaurant. Run one seed file with
`npm run db:seed -- supabase/seed/qa_staff_seed.sql`.

## Main files

- `src/features/billing/` — `schemas.ts`, `errors.ts`, `actions.ts` (`settleOrder`),
  `queries.ts`, `checkout.ts` (client estimate and payment rows), `invoice-model.ts`,
  `invoice-pdf.ts`, components (checkout form, payment fields, success, invoice document/receipt,
  invoice actions, invoices toolbar).
- `src/features/kitchen/` — `queries.ts`, `actions.ts`, `schemas.ts`, `dismissed-tickets.ts`,
  `components/kitchen-board.tsx`.
- Routes: `src/app/(app)/orders/[id]/checkout`, `src/app/(app)/invoices`,
  `src/app/(app)/invoices/[id]`, `src/app/(app)/kitchen`, `src/app/api/invoices/[id]/pdf/route.ts`.
- Changed: POS cart/terminal (checkout), order detail, tables board, module registry, money
  utilities (`splitTax`, `cashChange`), outline toggle style, print styles in the app shell.
- Tests: `tests/integration/billing.test.ts`, `tests/e2e/billing.spec.ts`,
  `tests/e2e/billing-access.spec.ts`, `src/features/billing/billing.test.ts`,
  `src/features/kitchen/kitchen.test.ts`; QA fixtures can scope cleanup by creator and serve
  leftover QA tickets.

## Test results (executed 2026-12-24)

| Suite                                    | Result                           |
| ---------------------------------------- | -------------------------------- |
| format, typecheck, lint                  | clean                            |
| Unit (`npm test`)                        | 140 passed (16 files)            |
| Build                                    | pass                             |
| Integration (`npm run test:integration`) | 67 passed (5 files)              |
| E2E (`npm run test:e2e`, 1440 + Pixel 7) | 122 passed, 14 skipped by design |
| `db:advisors`                            | no errors; intentional warnings  |
| Secret scan of the commit                | clean                            |

Not tested: real thermal printers (browser print only), Supabase Realtime (polling is used), high
invoice volumes, Safari and Firefox (Chromium only).

## Screenshots

`docs/screenshots/phase-4/`: checkout with split payment, payment success, invoice (desktop and
mobile), print receipt, invoice history, kitchen display (desktop and mobile), A4 PDF page 1 and
page 2 of a long invoice. The invoice page screenshots predate adding the year to invoice dates.
Phase 3 screenshots are in `docs/screenshots/phase-3/`.

## Remaining limitations

- No invoice void/refund workflow in the UI.
- Invoice line order follows insertion, which may differ from cart order for lines saved together.
- Kitchen display polls (15 s) instead of Realtime; dismissed cancellations are remembered per
  device only.
- PDF font is Latin-only (non-Latin names print as "?"; amounts labelled INR).
- No discount approval threshold (a reason is required and audited).
- The four seeded live Urban Kitchen orders remain open by design; the QA restaurant accumulates
  test invoices (immutable by design).
- `auth_leaked_password_protection` must be enabled in the Supabase dashboard.

## Phase 5 additions

- Migrations `20261224020000_restrict_order_amounts.sql` (column grants, `order_subtotals`,
  `order_line_prices`) and `20261224030000_sales_report.sql`; 13 migrations, local = remote.
- Passwords: `DEMO_PASSWORD` (reviewer accounts) and `DEMO_PRIVATE_PASSWORD` (all others) in
  `.env.local`; seeds never change existing passwords; rotate with
  `npm run db:rotate-passwords -- --confirm`.
- Tests: `tests/integration/financial-access.test.ts`, `tests/integration/reports.test.ts`,
  `tests/e2e/reports.spec.ts`, `tests/e2e/cross-browser.spec.ts` (`E2E_CROSS_BROWSER=1`).

## Next steps

Push to the GitHub repository, import into Vercel with the three public environment variables,
set the Supabase Auth site and redirect URLs, run the production smoke test, fill in the URLs in
`README.md` and `docs/SUBMISSION.md`.
