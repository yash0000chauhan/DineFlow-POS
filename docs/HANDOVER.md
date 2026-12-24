# DineFlow POS — Handover

Deployed on **2026-12-24**. Read `AGENTS.md`, `docs/PROGRESS.md`, `docs/FINAL_QA_REPORT.md` and
`docs/DATABASE.md` before continuing. Supabase project: `jkoccqlnzsbrbkpmmtug` only — use the
guarded `npm run db:*` scripts; never reset the remote database or delete demo data.

## Live deployment

| Item                   | Value                                               |
| ---------------------- | --------------------------------------------------- |
| Application            | https://dineflow-pos-ten.vercel.app                 |
| Login                  | https://dineflow-pos-ten.vercel.app/login           |
| Source                 | https://github.com/yash0000chauhan/DineFlow-POS     |
| Vercel project         | `dineflow-pos`                                      |
| Supabase Auth Site URL | `https://dineflow-pos-ten.vercel.app`               |
| Auth redirect          | `https://dineflow-pos-ten.vercel.app/auth/callback` |

Vercel production environment variables: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`. The service-role key is not set
on Vercel. Demo passwords are not in the repository.

`.env.local` and `playwright/.auth/` remain git-ignored. Demo passwords are not in the repository.

## Completed application features

P0 modules with `status: "done"` in `src/lib/modules.ts`:

| Area           | Features                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Auth and shell | Email/password sign-in and sign-up, onboarding, role-filtered navigation, restaurant switcher, settings                |
| Dashboard      | Live KPIs, date ranges, charts, best sellers, recent orders, occupancy, low stock                                      |
| Menu           | Categories and items, photos, availability, archive, search and filters                                                |
| POS            | Menu, cart, dine-in / takeaway / delivery, save, hold, send to kitchen, checkout                                       |
| Tables         | Live floor, table management, Bill on occupied tables                                                                  |
| Orders         | List, filters, detail, resume, cancel, void sent items                                                                 |
| Checkout       | Discount with reason, service charge, tax (CGST/SGST with GSTIN), cash with change, UPI/card reference, split payments |
| Invoices       | History, invoice view, A4 PDF, print receipt; issued invoices and payments are immutable                               |
| Kitchen        | New / Preparing / Ready board, notes, delay highlight, cancelled strip; no prices                                      |
| Reports        | Presets and custom range, breakdowns, transactions, formula-safe CSV export                                            |

Payments are **recorded** (cash, UPI, card), never processed. Planned and hidden from navigation:
inventory, customers, staff invitations, audit logs, AI insights.

Database: 13 migrations, local = remote. Kitchen staff cannot read `orders.subtotal` or
`order_items.unit_price`. Money is integer paise; rates are basis points.

## Latest independent QA findings

Independent QA started 2026-12-24 against commit `f1f05a6` and was stopped before the audit
report was finished. No application code was changed during that audit.

Completed independent checks:

- Production-build route crawl: **126** signed-in route/role visits and **8** anonymous checks.
  No console errors, failed requests, broken images, overflow or error-boundary text were logged.
  Signed-out visitors were redirected to login. Role denials matched the permission matrix
  (cashier/waiter blocked from kitchen and reports; kitchen blocked from POS, tables, invoices,
  checkout).
- Cashier → kitchen → checkout → invoice → reports workflow on the QA restaurant: **29 passed,
  1 failed** (see unresolved issues). Browser errors: **0**. Invoice `INV-000117` PDF downloaded.
  Dine-in payable ₹545.74 matched an independent calculation. Takeaway, delivery and split bills
  paid in full. Sales report counted 4 new invoices once each. Cashier CSV export was denied.
  Owner CSV rows and totals matched the report.
- Financial and security script on the QA restaurant: **41 passed, 0 failed**. Covered 45 bill
  combinations, 1-paisa and large bills, cash/split off-by-one, invalid discounts, idempotent
  retry, 6 concurrent settlements (exactly one invoice), kitchen amount denial (`42501`),
  cross-restaurant isolation, immutable invoices/payments, and storage upload denial. QA tax,
  service charge and menu prices were restored afterwards.
- Responsive screenshots at 390 / 768 / 1024 / 1280 / 1440 px for the main signed-in pages.
  At 768 px the POS and menu category rows clip the last chip; both rows use `overflow-x-auto`.
  POS chips were confirmed reachable by horizontal scroll. The menu chip re-check was in progress
  when QA was stopped.

No critical or high-severity application defect was confirmed in the checks that finished.

## Onboarding timeout investigation

During the first independent crawl (8 roles × 5 widths), `/onboarding` hit Playwright's 30 s
navigation timeout for a signed-in user who already belongs to a restaurant.

What the page does: `src/app/onboarding/page.tsx` calls `requireUser()` and
`getMemberships(user.id)`. If the user already has a membership and `?new=1` is absent, it
`redirect("/dashboard")`. That is a single 307, not a loop.

Follow-up loads (timeouts were **not** raised):

| Condition                                          | Result                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| Later full crawl                                   | `/onboarding` redirected to `/dashboard` for every signed-in role |
| 81 recorded `/onboarding` navigations (3 accounts) | **0 failures**, **0 failed requests**                             |
| Sequential `/onboarding` (n=36)                    | median **1140 ms**, max **1981 ms**                               |
| Mixed with `/orders` (n=12)                        | median **1169 ms**, max **1430 ms**                               |
| 8 concurrent tabs (n=24)                           | median **2774 ms**, max **4137 ms**                               |
| `/onboarding?new=1` (n=9)                          | median **431 ms**, max **578 ms**, stayed on the form             |
| All 81 onboarding loads                            | median **1201 ms**, max **4137 ms**                               |

Every successful `/onboarding` visit for a member ended as `307 /onboarding` then `200 /dashboard`.
No redirect loop and no authentication bounce to login.

Conclusion: the original timeout was not reproduced. Isolated retries alone were not treated as
proof. Repeated sequential, mixed and concurrent loads all finished well under 30 s. Concurrent
tabs were slower (max 4.1 s) but still succeeded. The remaining explanation is transient load on
the hosted Supabase project during the first aggressive crawl. This is **not** classified as a
confirmed application hang. It was also **not** re-tested under the original 8-role × 5-width
crawl after the investigation.

## Bugs discovered and fixed

Fixed earlier (already in `f1f05a6` and previous commits), not re-opened by this stop:

- Kitchen staff could read order prices through the API (column grants + role-checked RPCs).
- Demo/QA seeds could overwrite passwords or reuse foreign ids.
- Settings form could save pre-hydration edits.
- Login copy overstated GST billing; tax labels were inconsistent.
- Empty "today" dashboard now links to the last 30 days.

Independent QA (2026-12-24 morning): **no application bug was fixed**, because no confirmed
reproducible product defect was established before the stop. The working tree stayed clean at
`f1f05a6` until this documentation update.

## Unresolved issues

1. Known product limitations still stand: no payment gateway; no invoice void/refund UI; kitchen
   display polls every 15 s; PDF font is Latin-only; Firefox untested; P1/P2 modules not built.
2. `auth_leaked_password_protection` is still disabled on the Supabase project.
3. Later release checks confirmed POS save → reload with a waiting assertion, repeated the
   original `/onboarding` 8×5 crawl (40/40), and ran the production smoke test. Firefox remains
   untested.

## Tests completed and their actual results

### Last full automated suites (Phase 5, executed 2026-12-24, recorded in `docs/FINAL_QA_REPORT.md`)

| Suite                                         | Result                                                        |
| --------------------------------------------- | ------------------------------------------------------------- |
| `npm run format:check` / `typecheck` / `lint` | clean                                                         |
| `npm test`                                    | 146 passed, 17 files                                          |
| `npm run build`                               | pass                                                          |
| `npm run test:integration`                    | 77 passed, 7 files                                            |
| `npm run test:e2e` (1440 + Pixel 7)           | 135 passed, 14 skipped by design                              |
| WebKit smoke (`E2E_CROSS_BROWSER=1`)          | 2 passed                                                      |
| Firefox smoke                                 | not run (binary could not launch in this macOS sandbox)       |
| `npm run db:migrations`                       | 13 local = 13 remote                                          |
| `npm run db:advisors`                         | no errors; intentional RPC warnings + leaked-password warning |
| `npm audit`                                   | 0 vulnerabilities                                             |

These full suites were **not** re-run during the independent QA stop.

### Independent QA checks executed 2026-12-24 morning

| Check                           | Result                                                    |
| ------------------------------- | --------------------------------------------------------- |
| Production build + route crawl  | 126 OK + 8 anonymous; 0 logged issues                     |
| Onboarding timing investigation | 81 loads, 0 failures, median 1201 ms, max 4137 ms         |
| QA cashier workflow             | 29 passed, 1 failed (`saved order persists after reload`) |
| QA financial/security script    | 41 passed, 0 failed; settings and prices restored         |
| Responsive screenshots          | captured at 5 widths; chip overflow noted at 768 px       |

No tests were started after the stop request. Running Playwright/Vitest processes: none.
Port 3100 (QA production server): free. Local `npm run dev` on port 3000 was left running.

## Release acceptance

The 2026-12-24 production acceptance audit is in `docs/RELEASE_ACCEPTANCE.md`.
Decision: ready for submission, with the documented limitations.

## GitHub Actions

Latest inspected run on `93c1717` failed at `npm run build`. `npm run check` and
`format:check` passed. Add the two public Supabase variables as Actions secrets, then
rerun the workflow. Do not put passwords or the service-role key in GitHub secrets
unless CI should also run the database and browser suites.

## Remaining manual actions

- Share the reviewer password separately with the hiring team. Do not put it in git.
- Add GitHub Actions secrets for the two public Supabase variables, then rerun CI.
- Enable `auth_leaked_password_protection` in the Supabase dashboard if the plan allows.
- Optional: Firefox smoke, thermal printer, high invoice volume, Supabase Realtime.
- Unique Vercel deployment URLs (not the production alias) currently require Vercel login.
  Reviewers should use https://dineflow-pos-ten.vercel.app.

## Financial rules

Integer paise, basis-point rates. Subtotal (line snapshots) → discount → service charge on the
discounted subtotal → tax on discounted subtotal + service charge → total; each step rounds
half-up to the paisa (`calculateBill` and `settle_order` are parity-tested). Payments must sum
exactly to the total.

## Main files

- `src/features/billing/`, `src/features/kitchen/`, `src/features/reports/`, `src/features/pos/`
- Routes: checkout, invoices, kitchen, reports, `/api/invoices/[id]/pdf`, `/api/reports/sales`
- Migrations: `supabase/migrations/` (13 files)
- Seeds: `supabase/seed/`; rotate passwords with `npm run db:rotate-passwords -- --confirm`
