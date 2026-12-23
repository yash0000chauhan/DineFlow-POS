# DineFlow POS — Implementation Plan

Each phase ends with: `npm run check` + `npm run build` passing, relevant E2E tests passing,
`docs/PROGRESS.md` updated with real results, and a Git commit.

**Status:** Phase 0 done · Phase 1 done · Phase 2 done (dashboard + menu; table management moved to Phase 3 with the POS) · Phase 3 next.

| Phase                              | Scope                                                                                                                                                                                                                                             | Exit criteria                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **0. Foundation**                  | Next.js 16 + TS strict, Tailwind v4 + shadcn, Supabase clients, env validation, money module, Vitest, Playwright, ESLint, Prettier, rules, docs, CI workflow, Git                                                                                 | Typecheck, lint, unit tests, build and E2E smoke pass                                                  |
| **1. Data & Auth**                 | Migrations: enums, all P0 tables, RLS, helper and onboarding functions, seed script. Login/sign-up, `src/proxy.ts` session refresh and route protection, onboarding (create restaurant), app shell (sidebar, header, mobile sheet), settings page | Unauthenticated users redirected; RLS test proves cross-restaurant isolation; settings save and reload |
| **2. Dashboard & Menu**            | Analytics dashboard (`dashboard_metrics`, Recharts, date filters), menu categories and items CRUD, prices in paise, photos (Storage), availability, archive, search/filters, demo restaurant                                                      | Done: integration tests recompute dashboard figures; E2E menu CRUD, filters, roles                     |
| **3. POS, Orders & Kitchen**       | POS grid + cart (Zustand), `place_order`, `send_to_kitchen`, orders list/detail, kitchen display with Realtime, status transitions                                                                                                                | E2E: order from POS appears on kitchen display and moves to ready                                      |
| **4. Billing, Payments, Invoices** | `issue_invoice`, discount/service charge, `record_payment` with split + change, invoice list, PDF, void                                                                                                                                           | E2E: settle bill with split payment, download PDF; parity test TS vs DB totals                         |
| **5. Dashboard & Reports**         | KPIs and charts (Recharts) from SQL aggregates, date ranges, CSV export                                                                                                                                                                           | Numbers verified against seeded transactions in tests                                                  |
| **6. P1 modules**                  | Customers, staff invitations and roles, inventory with movements, audit log viewer                                                                                                                                                                | Role-restricted pages verified per role                                                                |
| **7. P2 AI insights**              | Server-side LLM summary of aggregated real data, disabled state without key                                                                                                                                                                       | Works with key; honest disabled state without                                                          |
| **8. Hardening & Deploy**          | Accessibility pass, responsive QA at 375/768/1280, error/empty states, Vercel deploy, production Supabase, README walkthrough                                                                                                                     | Production URL passes smoke E2E via `E2E_BASE_URL`                                                     |

## Risks

| Risk                        | Mitigation                                                        |
| --------------------------- | ----------------------------------------------------------------- |
| Time box (24h)              | P0 first, each phase shippable; P1/P2 only after P0 is verified   |
| Concurrency on bills/tables | Row locks inside Postgres functions                               |
| RLS mistakes                | Policy tests with two users across two restaurants                |
| Realtime connection drops   | Kitchen display shows connection state and refetches on reconnect |
