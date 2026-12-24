# DineFlow POS — Handover

Stopped on **2026-12-24** at the user's request after an independent QA audit that was still in
progress. Application code is unchanged from the last feature commit. Read `AGENTS.md`,
`docs/PROGRESS.md`, `docs/FINAL_QA_REPORT.md` and `docs/DATABASE.md` before continuing.
Supabase project: `jkoccqlnzsbrbkpmmtug` only — use the guarded `npm run db:*` scripts; never
reset the remote database or delete demo data.

## Latest Git commit and working tree status

| Item                  | Value                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch                | `main`                                                                                                                                                                    |
| Latest commit at stop | `f1f05a6020c6b75b288a39b58a098ea0bc4b1e51` (`f1f05a6`) — `docs: README, interview guide, demo script, submission, final QA report and screenshots` (2026-12-24 08:33 IST) |
| Working tree at stop  | Clean. No uncommitted application, test or secret files.                                                                                                                  |
| Remote                | None. GitHub has not been created or pushed.                                                                                                                              |
| This handover         | Documentation only, committed on top of `f1f05a6`.                                                                                                                        |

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

1. **Independent QA is incomplete.** Accessibility pass, remaining UX review, and the menu
   category-chip re-check at 768 px were not finished.
2. **Workflow FAIL: "saved order persists after reload".** The independent script called
   `isVisible()` immediately after `reload()`, without waiting for cart rehydration. The same
   workflow then sent that order to the kitchen, which requires the cart to still hold the items.
   A follow-up screenshot showed a saved QA order still in the cart after reload. The official
   E2E test `pos.spec.ts` already saves, reloads and waits for the line; that suite last passed
   in Phase 5. This FAIL is **not** confirmed as an application bug. It was not re-run with a
   waiting assertion after the stop request.
3. **Onboarding timeout** was not reproduced, but the original 8×5 crawl was not repeated after
   the investigation.
4. Known product limitations still stand: no payment gateway; no invoice void/refund UI; kitchen
   display polls every 15 s; PDF font is Latin-only; Firefox untested; P1/P2 modules not built.
5. `auth_leaked_password_protection` is still disabled on the Supabase project.
6. `docs/FINAL_QA_REPORT.md` still contains the placeholder `PRODUCTION_SMOKE`.
   `README.md` and `docs/SUBMISSION.md` still contain `APP_URL`, `REPO_URL` and `DEPLOY_STATUS`.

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

## Tests still pending

- Re-run of `npm run check`, `npm run build`, integration and E2E after any future code change.
- Waiting-assertion retest of POS save → reload, if that FAIL is investigated again.
- Repeat of the original 8-role × 5-width crawl, including `/onboarding`.
- Finish the 768 px menu category-chip reachability check.
- Firefox.
- Production smoke against a live Vercel URL (`GET /api/health`, login, one read-only page).
- GitHub Actions (no remote yet).
- Real thermal printer, high invoice volume, Supabase Realtime.

## Deployment blockers

1. No GitHub repository URL; nothing has been pushed.
2. No Vercel project or production URL.
3. README / SUBMISSION still have `APP_URL`, `REPO_URL`, `DEPLOY_STATUS` placeholders.
4. Supabase Auth Site URL and Redirect URLs are still local; production URL must be added.
5. Vercel needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
   `NEXT_PUBLIC_SITE_URL`. Never set `SUPABASE_SERVICE_ROLE_KEY` on Vercel.
6. Independent QA was stopped before a finished release report.
7. Production smoke has not been run.
8. `auth_leaked_password_protection` still needs a dashboard change (may require a paid plan).

Do not deploy until the GitHub remote, Vercel import, Auth URLs and production smoke are done.

## Exact next steps

1. Create or provide the GitHub repository URL. Push `main` (do not commit `.env.local`).
2. Import the repo into Vercel. Set the three public environment variables. Deploy.
3. In Supabase Auth URL configuration, set the production Site URL and
   `<production URL>/auth/callback`.
4. Run the production smoke test. Replace `APP_URL`, `REPO_URL`, `DEPLOY_STATUS` and
   `PRODUCTION_SMOKE` in README, `docs/SUBMISSION.md` and `docs/FINAL_QA_REPORT.md`.
5. Share reviewer passwords separately (`DEMO_PASSWORD` for the four Urban Kitchen staff
   accounts). Do not put passwords in git.
6. Optionally finish the stopped QA items: waiting save/reload retest, menu chip check, Firefox
   if the sandbox allows it.
7. Enable leaked-password protection in the Supabase dashboard if the plan allows.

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
