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
| E2E-07  | Table CRUD and status change                                                                                                | 3     | Planned |
| E2E-08  | POS order → kitchen display → ready → served                                                                                | 3     | Planned |
| E2E-09  | Issue invoice with discount, split payment, PDF download                                                                    | 4     | Planned |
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

## Unit coverage

- `src/lib/money.ts`: discount types, rounding, validation.
- Zod schemas: auth (login, sign-up) and restaurant (onboarding, settings, percent → basis points, GSTIN).
- Permission matrix and role-filtered navigation.
- Open-redirect protection (`safeNextPath`).
- Time-zone-aware greeting.

## Manual QA checklist (per phase)

Responsive at 375 / 768 / 1280 px · keyboard navigation · loading, empty and error states · toast on
every mutation.

## Reporting

Real command output summaries are recorded in `docs/PROGRESS.md`. No result is recorded unless it
was executed.
