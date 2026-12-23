# DineFlow POS

Restaurant billing and management software: point of sale, table management, kitchen display,
billing with payment recording, invoices, menu management, reports and settings.

> **Status:** Phase 0 (foundation) complete. Feature modules are delivered phase by phase — see
> [`docs/PROGRESS.md`](docs/PROGRESS.md).

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui ·
Supabase (Postgres, Auth, Realtime) · Zod · React Hook Form · Zustand · Recharts · Lucide ·
Sonner · jsPDF · Vitest · Playwright · Vercel.

## Getting started

Requirements: Node.js ≥ 22, npm, a Supabase project.

```bash
npm install
cp .env.example .env.local   # fill in Supabase URL and publishable key
npm run dev                  # http://localhost:3000
```

Without Supabase credentials the app still builds and runs; the home page and `/api/health`
report that the backend is not configured.

## Scripts

| Script                        | Description                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`                 | Start the development server                                                  |
| `npm run build` / `npm start` | Production build / serve                                                      |
| `npm run check`               | Typecheck, lint and unit tests                                                |
| `npm test`                    | Vitest unit tests                                                             |
| `npm run test:e2e`            | Playwright E2E (desktop + mobile); run `npx playwright install chromium` once |
| `npm run format`              | Prettier                                                                      |

## Project structure

```
src/app/            routes, layouts, route handlers
src/features/       one folder per module (actions, queries, schemas, components)
src/components/     ui (shadcn), layout, shared
src/lib/            env, money, supabase clients, module registry
src/stores/         Zustand stores
supabase/migrations SQL schema, RLS policies, functions
tests/              unit and e2e suites
docs/               PRD, architecture, database, plan, test plan, progress
```

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database design](docs/DATABASE.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Test plan](docs/TEST_PLAN.md)
- [Progress log](docs/PROGRESS.md)

## Security

Row Level Security on every table, Zod validation on every server input, role checks on every
sensitive action, no service-role key in the application runtime, security headers via
`next.config.ts`. See [`.cursor/rules/security.mdc`](.cursor/rules/security.mdc).

## Deployment

Vercel with environment variables `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Health check: `GET /api/health`.
