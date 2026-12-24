# DineFlow POS — Release Acceptance Audit

Executed 2026-12-24 against the public Vercel deployment and GitHub repository.
Supabase project: `jkoccqlnzsbrbkpmmtug` only. Passwords are not recorded here.

## Release decision

**READY FOR SUBMISSION**

The public application loads over HTTPS, reviewer accounts sign in, and a complete QA
dine-in billing workflow reconciled across checkout, invoice, payment, dashboard, reports,
PDF and CSV. No P0 or P1 production defect was found. GitHub Actions still fails at
`npm run build` because the public Supabase variables are not stored as Actions secrets;
Vercel production builds succeed with those variables set.

## URLs and commits

| Item                           | Value                                                                 |
| ------------------------------ | --------------------------------------------------------------------- |
| Application                    | https://dineflow-pos-ten.vercel.app                                   |
| Login                          | https://dineflow-pos-ten.vercel.app/login                             |
| GitHub                         | https://github.com/yash0000chauhan/DineFlow-POS                       |
| Branch                         | `main`                                                                |
| Commit at audit start          | `6055727` (docs on top of application commit `57b7b99`)               |
| Follow-up commits              | `d0592a4` PDF route types; `8d2c46e` CI compact-currency test         |
| Production deployment at audit | Ready and aliased to the production URL                               |
| Production build               | Next.js routes compiled; `/api/health` returned `supabase: reachable` |

The original assignment PDF was not in the repository or on the Desktop. Compliance is
judged against the documented assessment requirements in `README.md`, `docs/PRD.md` and
`docs/SUBMISSION.md`.

## Assignment compliance

| Requirement                                | Evidence                                                                                | Result |
| ------------------------------------------ | --------------------------------------------------------------------------------------- | ------ |
| Complete restaurant billing application    | POS, tables, orders, kitchen, checkout, invoices, reports, menu, settings on production | PASS   |
| Professional, user-friendly interface      | Production screenshots at 1440 / 1280 / 768 / 390; DineFlow branding preserved          | PASS   |
| Functional implementation, not a prototype | Live Supabase data; QA order #465 settled as `INV-000260`                               | PASS   |
| Publicly accessible deployment             | HTTPS 200 on `/login`; no Vercel auth wall on the production alias                      | PASS   |
| Working login URL                          | https://dineflow-pos-ten.vercel.app/login                                               | PASS   |
| Working dummy reviewer credentials         | Manager, cashier, waiter and kitchen signed in to The Urban Kitchen                     | PASS   |
| Accessible GitHub source                   | Public repo, `main`, source, migrations, tests, README                                  | PASS   |
| Basic technical documentation              | README, architecture, database, interview guide, demo script                            | PASS   |
| Explainable implementation                 | Interview guide and architecture docs match the code                                    | PASS   |
| Tested functionality                       | Prior local suites plus this production audit                                           | PASS   |

P1/P2 modules (inventory movements, customers, staff invitations, audit-log screens, AI)
are documented as not built. They are not treated as failed P0 requirements.

## Production functional audit

Fresh browser sessions against the production URL.

- Public `/` redirects to `/login`. Logged-out `/dashboard` redirects to login.
- Invalid password shows an error. Session survives refresh. Logout returns to login.
- Reviewer roles land on The Urban Kitchen with the correct role label; no onboarding redirect.
- Manager: dashboard KPIs, 30-day reports, CSV export, settings for The Urban Kitchen.
- Cashier denied reports. Waiter denied invoices. Kitchen denied POS; kitchen display shows no ₹ amounts.
- Menu images load. QA menu search works. Invalid GSTIN is rejected on QA settings.
- Complete dine-in workflow on QA table Q1: quantities, note `AUDIT-NOTE less oil`, save,
  occupy, send, kitchen Preparing → Ready, incremental KOT with only the new item, 10%
  discount, insufficient cash rejected, cash settlement, one invoice, PDF, history, table release.
- Takeaway UPI `INV-000261`, delivery card `INV-000262`, split cash+UPI `INV-000263`.
- Duplicate settlement rejected with `order_settled`. Paid checkout blocked.
- Report presets Today / Yesterday / 7 days / 30 days load. Print receipt calls `window.print`.
- Urban Kitchen preserved: 4 open orders, 591 invoices.

## Financial reconciliation

QA restaurant rates during the audit: tax 5% (500 bps), service charge 0.

Dine-in order #465:

- Subtotal ₹550.00
- Discount 10% = ₹55.00
- Tax 5% of ₹495.00 = ₹24.75
- Total ₹519.75
- Cash received ₹600.00, change ₹80.25

Checkout payable = stored invoice total = payment sum = dashboard revenue increase =
report billed increase = CSV row `INV-000260` (`519.75`). Split payments on `INV-000263`
sum to the invoice total and are not double-counted.

The assignment example (₹1,000 − 10% + 5% = ₹945, ₹1,000 cash → ₹55 change) remains
covered by existing unit and integration tests. This is not a claim of statutory GST compliance.

## Security

- Kitchen `unit_price`, `subtotal` and `select *` fail with `42501`.
- Coastal Curry House cannot read Urban Kitchen invoices.
- Issued invoices and payments cannot be updated.
- Kitchen cannot settle an order.
- Auth Site URL is `https://dineflow-pos-ten.vercel.app`; redirect URLs include the production
  `/auth/callback` and local callbacks. Production redirects do not point at localhost.
- `auth_leaked_password_protection` is still disabled (advisor warning).
- Git history and tracked files contain no demo passwords or service-role keys. `.env.local` is not tracked.
- Vercel production env vars present: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `NEXT_PUBLIC_SITE_URL`. Service-role key is not set on Vercel.

## PDF and CSV

Production PDF `INV-000260` is a valid PDF. It shows QA Onboarding Kitchen, items and quantities,
note, discount, tax, total INR 519.75, cash received 600.00, change 80.25, and date 24 Dec 2026.
CSV headers match the report export; the `INV-000260` row matches the invoice. Formula-injection
protection remains covered by unit tests. Physical thermal printers were not tested.

## UI / UX

Production screens at 1440, 1280, 768 and 390 px showed no horizontal overflow on dashboard
and reports. Login, dashboard, invoice, kitchen and mobile navigation were usable. No dead
navigation or unfinished placeholders were found on the audited screens.

## Bugs

| ID   | Severity | Finding                                                                                        | Disposition                                     |
| ---- | -------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| RA-1 | P2       | GitHub Actions `npm run check` failed: `RouteContext` is missing until Next.js generates types | Fixed by typing the PDF route params explicitly |
| RA-4 | P2       | After RA-1, CI on Node 22 failed `formatMoneyCompact` (`₹45.0K` vs `₹45K`)                     | Test now accepts both ICU compact forms         |
| RA-2 | P3       | Unique Vercel deployment URLs require Vercel login; the production alias does not              | Documented; reviewers use the production URL    |
| RA-3 | P3       | `auth_leaked_password_protection` disabled                                                     | Documented; may need a paid plan                |

No P0 or P1 production bug was found.

## Tests

### Run during this audit

| Check                                                       | Result                                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| Production browser audit                                    | passed after correcting the cash-tender script (₹500 was below ₹519.75) |
| `tsc --noEmit` with `.next` moved aside, after the type fix | pass                                                                    |
| `npm run format:check`                                      | clean                                                                   |
| `npm run check`                                             | typecheck, lint clean; 146 unit tests passed                            |
| `npm run build`                                             | pass                                                                    |
| `npm run db:migrations`                                     | 13 local = 13 remote                                                    |
| `npm run db:advisors`                                       | no errors; intentional RPC warnings + leaked-password warning           |
| Secret scan                                                 | clean                                                                   |

### Previously verified, not fully rerun in this audit

Unit 146, integration 77, Playwright 135 passed / 14 skipped, WebKit 2/2, `npm audit` 0
vulnerabilities. Those suites were last executed earlier on 2026-12-24. Firefox was not run.

GitHub Actions on `6055727` and `57b7b99` failed because `RouteContext` was missing.
After that type fix, CI on `d0592a4` failed the Node 22 compact-currency assertion.
On `8d2c46e` and `93c1717`, `npm run check` and `format:check` passed, then `npm run build`
failed. Integration and E2E steps were skipped because `DEMO_PASSWORD` was empty.
A local reproduction without Supabase env fails while prerendering `/invoices` because
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are unset.
The workflow reads those values from GitHub Actions secrets. Listing or creating those
secrets, and rerunning the workflow, requires GitHub authentication that was not available
in this cleanup pass. Vercel production already has `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SITE_URL`. Auth Site URL is
`https://dineflow-pos-ten.vercel.app`. CI does not need `NEXT_PUBLIC_SITE_URL` for the
current build failure.

## Remaining limitations

Payments are recorded, not processed. No refund or invoice-void UI. Kitchen display polls
every 15 s. PDF font is Latin-only. Firefox untested. Inventory, customers, staff invitations
and audit-log screens are not built. Leaked-password protection is disabled.

## Manual actions

- Share the reviewer password privately.
- Add GitHub Actions secrets `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` so CI can build. Demo passwords are only needed
  if CI should also run integration and E2E tests.
- Optionally enable leaked-password protection if the Supabase plan allows.
