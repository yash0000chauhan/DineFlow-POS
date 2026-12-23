# AGENTS.md — DineFlow POS

Guidance for AI coding agents working in this repository. Detailed rules live in `.cursor/rules/*.mdc`.

## Start here

1. Read `docs/PROGRESS.md` (current state) and `docs/IMPLEMENTATION_PLAN.md` (next phase).
2. Read `docs/ARCHITECTURE.md` and `docs/DATABASE.md` before touching data flow or schema.

## Commands

| Purpose                       | Command                               |
| ----------------------------- | ------------------------------------- |
| Dev server                    | `npm run dev` (http://localhost:3000) |
| Typecheck + lint + unit tests | `npm run check`                       |
| Production build              | `npm run build`                       |
| E2E tests                     | `npm run test:e2e`                    |
| RLS integration tests         | `npm run test:integration`            |
| Apply migrations              | `npm run db:push -- --yes`            |
| Regenerate DB types           | `npm run db:types`                    |
| Seed demo data (idempotent)   | `npm run db:seed`                     |
| Format                        | `npm run format`                      |

## Supabase safety

- The account owns unrelated production projects. Only ever target `jkoccqlnzsbrbkpmmtug`
  (`SUPABASE_PROJECT_REF`); use the `db:*` scripts or pass `--remote=<ref>` explicitly.
- Use `--read-only` for inspection queries. Never reset or delete data; seeds must be idempotent.
- After any schema change: migration file → `db:push` → `db:types` → `test:integration`.

## Hard rules

- No fake functionality, mock data in production paths, hardcoded analytics or simulated payment gateways.
- No navigation to unfinished screens: gate with `src/lib/modules.ts` status.
- Money is integer paise via `@/lib/money`; rates are basis points.
- Every Server Action: Zod `safeParse` → auth + role check → query/RPC → return `ActionResult`.
- RLS on every table; never use the service-role key in application code.
- Never swallow errors; surface them to the user or `console.error` them.
- Never report a test result that was not actually executed.
- After each phase: `npm run check` and `npm run build` pass → update `docs/PROGRESS.md` → commit.

## Layout

`src/app` routes · `src/features/<module>` vertical slices · `src/components/{ui,layout,shared}` ·
`src/lib` helpers (auth/session, permissions) · `src/stores` Zustand · `supabase/migrations` SQL ·
`tests/{integration,e2e}` (unit tests sit next to source).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
