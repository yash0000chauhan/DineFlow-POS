# DineFlow POS

Restaurant billing and management software: point of sale, table management, kitchen display,
billing with payment recording, invoices, menu management, reports and settings.

> **Status:** Phase 4 complete — authentication, onboarding, roles, settings, analytics dashboard,
> menu management, POS, tables, orders, checkout with payment recording (cash, UPI, card, split),
> invoices with PDF and print receipts, and the kitchen display. Reports and deployment follow —
> see [`docs/PROGRESS.md`](docs/PROGRESS.md) and [`docs/HANDOVER.md`](docs/HANDOVER.md).

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui ·
Supabase (Postgres, Auth, Realtime) · Zod · React Hook Form · Zustand · Recharts · Lucide ·
Sonner · jsPDF · Vitest · Playwright · Vercel.

## Getting started

Requirements: Node.js ≥ 22, npm, a Supabase project linked with the Supabase CLI
(`npx supabase login` and `npx supabase link --project-ref <ref>`).

```bash
npm install
cp .env.example .env.local   # Supabase URL + publishable key, SUPABASE_PROJECT_REF, DEMO_PASSWORD
npm run db:push -- --yes     # apply migrations to the linked project
npm run db:seed              # idempotent demo data and demo accounts
npm run dev                  # http://localhost:3000
```

Without Supabase credentials the app still builds; the login page and `/api/health` report that the
backend is not configured.

## Demo accounts

All demo accounts use the password stored in `DEMO_PASSWORD` in `.env.local` (set when seeding;
it is never committed).

**The Urban Kitchen** is the primary demo restaurant (full menu with photos and 30 days of sales).

| Email                                | Role                                                     | Restaurant                          |
| ------------------------------------ | -------------------------------------------------------- | ----------------------------------- |
| `owner@urbankitchen.example.com`     | Owner                                                    | The Urban Kitchen                   |
| `manager@urbankitchen.example.com`   | Manager                                                  | The Urban Kitchen                   |
| `cashier@urbankitchen.example.com`   | Cashier                                                  | The Urban Kitchen                   |
| `waiter@urbankitchen.example.com`    | Waiter                                                   | The Urban Kitchen                   |
| `kitchen@urbankitchen.example.com`   | Kitchen                                                  | The Urban Kitchen                   |
| `owner@spiceroute.example.com`       | Owner                                                    | Spice Route Bistro                  |
| `manager@spiceroute.example.com`     | Manager                                                  | Spice Route Bistro                  |
| `cashier@spiceroute.example.com`     | Cashier                                                  | Spice Route Bistro                  |
| `waiter@spiceroute.example.com`      | Waiter                                                   | Spice Route Bistro                  |
| `kitchen@spiceroute.example.com`     | Kitchen                                                  | Spice Route Bistro                  |
| `owner@coastalcurry.example.com`     | Owner                                                    | Coastal Curry House (second tenant) |
| `qa.onboarding@dineflow.example.com` | Owner of a restaurant created by the onboarding E2E test | QA Onboarding Kitchen               |
| `qa.cashier@dineflow.example.com`    | Cashier (billing tests)                                  | QA Onboarding Kitchen               |
| `qa.kitchen@dineflow.example.com`    | Kitchen (kitchen display tests)                          | QA Onboarding Kitchen               |

New accounts can sign up at `/signup`; Supabase sends a confirmation email, then the user creates
their restaurant on `/onboarding`.

## Scripts

| Script                            | Description                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`                     | Start the development server                                                         |
| `npm run build` / `npm start`     | Production build / serve                                                             |
| `npm run check`                   | Typecheck, lint and unit tests                                                       |
| `npm test`                        | Vitest unit tests                                                                    |
| `npm run test:integration`        | RLS and authorization tests against Supabase with real demo accounts                 |
| `npm run test:e2e`                | Playwright E2E (desktop + mobile); run `npx playwright install chromium` once        |
| `npm run db:push` / `db:push:dry` | Apply / preview migrations on the linked project (guarded by `SUPABASE_PROJECT_REF`) |
| `npm run db:types`                | Regenerate `src/types/database.ts` from the live schema                              |
| `npm run db:seed`                 | Seed demo data (idempotent, never deletes)                                           |
| `npm run db:advisors`             | Supabase security and performance advisors                                           |
| `npm run format`                  | Prettier                                                                             |

## Project structure

```
src/app/              routes: (auth) login/signup, (app) dashboard/settings, onboarding, auth callback
src/proxy.ts          session refresh and route protection (Next.js 16 proxy)
src/features/         one folder per module (actions, queries, schemas, components)
src/components/       ui (shadcn), layout (sidebar, header), shared
src/lib/              auth (session, permissions), supabase clients, env, money, module registry
supabase/migrations   SQL schema, RLS policies, functions
supabase/seed         demo data template
scripts/              guarded Supabase CLI wrappers and seeding
tests/                unit (next to source), integration, e2e
docs/                 PRD, architecture, database, plan, test plan, progress
```

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Test plan](docs/TEST_PLAN.md)
- [Progress log](docs/PROGRESS.md)

## Security

- Row Level Security on every table; `anon` has no table privileges; composite tenant foreign keys.
- Role checks in every Server Action (`authorize(permission)`) and again in RLS.
- Zod validation on every server input; same-origin `next=` redirects only.
- No service-role key in the application runtime; financial tables are write-protected.
- Audit log of settings and membership changes; security headers via `next.config.ts`.

See [`.cursor/rules/security.mdc`](.cursor/rules/security.mdc).

## Deployment

Vercel with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
`NEXT_PUBLIC_SITE_URL`. Add the deployed URL to Supabase Auth → URL configuration (site URL and
redirect URLs) so confirmation emails link back correctly. Health check: `GET /api/health`.
