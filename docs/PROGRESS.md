# DineFlow POS — Progress Log

Only results that were actually executed are recorded here.

## Phase 0 — Foundation ✅ (2026-12-23)

### Delivered

- Next.js 16.5.3 App Router, React 19.3.1, TypeScript 5.9 strict (+ `noUncheckedIndexedAccess`).
- Tailwind CSS 4.3 + shadcn/ui (Radix, Nova preset) with DineFlow brand tokens in `src/app/globals.css`;
  21 UI primitives installed. Geist Sans / Geist Mono.
- Dependencies: Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Zod 4, React Hook Form, Zustand 5,
  Recharts 3, Lucide, Sonner, jsPDF + autotable, date-fns.
- Foundation code: validated env access (`src/lib/env.ts`), browser/server Supabase clients,
  `ActionResult` type, integer-paise billing math (`src/lib/money.ts`), module registry that gates
  navigation (`src/lib/modules.ts`), `/api/health` endpoint, 404 and error boundaries, security headers.
- Tooling: ESLint 9 flat config (next core-web-vitals + typescript), Prettier with Tailwind plugin,
  Vitest 5 (jsdom + Testing Library), Playwright (desktop + Pixel 7 Chromium), GitHub Actions CI workflow.
- Persistent rules (`.cursor/rules/*.mdc`), `AGENTS.md`, README and all docs.
- Upgraded from the Next 15 scaffold to Next 16 to clear a high-severity PostCSS advisory; `npm audit`: 0 vulnerabilities.

### Verification (executed 2026-12-23)

| Check                  | Result                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run typecheck`    | pass, 0 errors                                                                                               |
| `npm run lint`         | pass, 0 problems                                                                                             |
| `npm test`             | 3 files, 16 tests passed                                                                                     |
| `npm run format:check` | pass                                                                                                         |
| `npm run build`        | pass; routes `/` (static), `/_not-found`, `/api/health` (dynamic)                                            |
| `npm run test:e2e`     | 6 passed (3 tests × desktop-chromium, mobile-chromium)                                                       |
| `npm run dev`          | `GET /` 200; `GET /api/health` 503 `{"checks":{"supabase":"not_configured"}}` (expected, no credentials yet) |
| Visual check           | Home page reviewed at 1280px and 390px; fixed Geist font not applying (font variables moved to `<html>`)     |

### Not yet verified

- GitHub Actions workflow has not run (no remote repository yet).
- Supabase connectivity: no project credentials configured.
- Vercel deployment: not set up.

## Phase 1 — Data, Auth, Roles, Shell, Settings ✅ (2026-12-23)

Target: Supabase project `dineflow-pos` (`jkoccqlnzsbrbkpmmtug`) only. Every remote command was
issued with an explicit `--remote=jkoccqlnzsbrbkpmmtug` or through `scripts/supabase-guard.mjs`.
No data was reset or deleted.

### Delivered

- **Database:** 6 migrations applied (schema for all P0/P1 tables, enums, composite tenant foreign
  keys, RLS on all 16 tables, column-level update grants, `private` auth helpers, audit triggers,
  profile triggers, `create_restaurant`, `accept_pending_invitations`, FK indexes). Types generated.
- **Auth:** Supabase email/password with `@supabase/ssr` cookies; `src/proxy.ts` refreshes sessions
  and protects routes; `/auth/callback` handles PKCE `code` and `token_hash` confirmation links;
  open-redirect-safe `next=`; local-scope sign-out.
- **Pages:** premium split-screen login and sign-up (with "check your email" state), onboarding,
  dashboard (live counts, team, billing setup, low stock), restaurant settings, access-denied state,
  loading skeleton.
- **Roles:** permission matrix in `src/lib/auth/permissions.ts` mirrored by RLS; `authorize()` guard in
  Server Actions; navigation filtered by role and module status.
- **Shell:** fixed sidebar on desktop, sheet navigation on tablet/mobile, header with restaurant
  switcher (multi-restaurant users) and account menu.
- **Demo data:** idempotent seed (`npm run db:seed`) with two restaurants and seven demo accounts;
  password read from `.env.local`, never committed.
- **Tooling:** guarded `db:*` scripts, Vitest integration config, Playwright setup project with
  per-role saved sessions, CI updated to run DB/E2E suites only when secrets exist.

### Verification (executed 2026-12-23)

| Check                                         | Result                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Supabase connectivity                         | CLI target confirmed `jkoccqlnzsbrbkpmmtug`; read-only inspection showed an empty project before migrating                  |
| `npm run db:push`                             | 6 migrations applied, no errors                                                                                             |
| RLS status query                              | RLS enabled on 16/16 public tables; `anon` select privilege false on all                                                    |
| `npm run db:seed`                             | 7 demo users, 2 restaurants, 45 menu items, 16 tables; re-run produced identical counts (idempotent)                        |
| Demo sign-in (supabase-js)                    | owner signs in; sees only Spice Route Bistro and 40 of 45 menu items                                                        |
| `npm run typecheck` / `lint` / `format:check` | pass, 0 errors, 0 problems                                                                                                  |
| `npm test`                                    | 8 files, 56 tests passed                                                                                                    |
| `npm run test:integration`                    | 16 tests passed (anon denial, cross-tenant read/write/FK isolation, role checks, write-protected billing tables, audit log) |
| `npm run build`                               | pass; proxy + 9 routes                                                                                                      |
| `npm run test:e2e`                            | 43 passed, 2 skipped by design (data-mutating tests run on desktop only) across setup, desktop-chromium and mobile-chromium |
| Visual check                                  | Login, dashboard (1440px, 820px, 412px), settings, access-denied reviewed                                                   |
| `npm run db:advisors`                         | only intentional findings remain (see docs/DATABASE.md) plus `auth_leaked_password_protection`                              |

### Bugs found and fixed during verification

- **Settings form rendered empty before hydration** (React Hook Form `register` sets values only on
  the client). An E2E run read the empty value and its cleanup saved `NULL` over the seeded receipt
  footer; the audit log showed the exact change. Fixed by rendering `defaultValue` server-side,
  hardening the test to wait for loaded values, and restoring the footer through the owner account.
- **Onboarding page had no heading** (card title rendered as a `div`); now an `<h1>`.
- **Slow first render after sign-in** (sequential profile query + duplicate `router.refresh()`):
  name now comes from the verified JWT claims (ES256, verified locally) and the duplicate render was
  removed.

### Known limitations / external configuration

- `auth_leaked_password_protection` is disabled on the project (Supabase Auth setting; available on
  paid plans). Not changed without approval.
- Supabase's built-in email sender is rate-limited (2/hour) and intended for testing; production
  sign-up confirmation needs custom SMTP.
- Before deploying, add the production URL to Supabase Auth site URL / redirect URLs.
- GitHub Actions and Vercel are not yet set up (no remote repository).

## Phase 2 — Menu & Tables ⏳ next

See `docs/IMPLEMENTATION_PLAN.md`.
