# DineFlow POS — Test Plan

## Layers

| Layer          | Tool                                      | Location                         | Runs in                          |
| -------------- | ----------------------------------------- | -------------------------------- | -------------------------------- |
| Static         | TypeScript strict, ESLint                 | —                                | `npm run check`, CI              |
| Unit           | Vitest                                    | `src/**/*.test.ts`, `tests/unit` | `npm test`, CI                   |
| Component      | Vitest + Testing Library (jsdom)          | `src/**/*.test.tsx`              | `npm test`, CI                   |
| Database / RLS | SQL tests against a Supabase test project | `supabase/tests` (Phase 1)       | manual + CI when secrets present |
| End-to-end     | Playwright, desktop + Pixel 7 Chromium    | `tests/e2e`                      | `npm run test:e2e`, CI           |

## Critical workflows (E2E)

| ID     | Workflow                                                                | Phase |
| ------ | ----------------------------------------------------------------------- | ----- |
| E2E-00 | Home renders, 404 page, health endpoint + security headers              | 0     |
| E2E-01 | Sign in, protected route redirect, sign out                             | 1     |
| E2E-02 | Onboarding creates restaurant; settings persist                         | 1     |
| E2E-03 | Menu category + item CRUD, availability toggle                          | 2     |
| E2E-04 | Table CRUD and status change                                            | 2     |
| E2E-05 | POS order → kitchen display → ready → served                            | 3     |
| E2E-06 | Issue invoice with discount, split payment, PDF download                | 4     |
| E2E-07 | Dashboard and reports reflect the settled order                         | 5     |
| E2E-08 | Role restrictions (kitchen cannot bill, cashier cannot change settings) | 6     |

## Unit coverage targets

- `src/lib/money.ts`: every branch (discount types, rounding, validation) — **done in Phase 0**.
- Zod schemas for each module: valid, boundary and invalid inputs.
- Permission helpers: every role × action.
- Report aggregation helpers.

## Security tests

- Cross-tenant read/write denied under RLS (two users, two restaurants).
- Direct inserts into `invoices`/`payments` denied; only RPCs succeed.
- Server Actions reject unauthenticated calls and invalid payloads.

## Manual QA checklist (per phase)

Responsive at 375 / 768 / 1280 px · keyboard navigation · loading, empty and error states · toast on every mutation.

## Reporting

Real command output summaries are recorded in `docs/PROGRESS.md`. No result is recorded unless it was executed.
