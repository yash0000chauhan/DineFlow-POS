# DineFlow POS — Architecture

## Overview

```
Browser (React 19 client components, Zustand cart, 15 s polling on the kitchen display)
   │  Server Actions / RSC requests (cookies carry Supabase session)
   ▼
Next.js 16 App Router on Vercel
   ├─ src/proxy.ts           refresh session, redirect unauthenticated users
   ├─ Server Components      reads via features/*/queries.ts
   ├─ Server Actions         Zod validate → role check → Supabase query/RPC → revalidatePath
   └─ Route Handlers         /api/health, /api/invoices/[id]/pdf, /api/reports/sales (CSV)
   │  PostgREST + RPC with the user's JWT (never the service role)
   ▼
Supabase: Postgres (RLS on every table, column grants, atomic functions) · Auth · Storage
```

## Key decisions

| Decision                                                | Rationale                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Next.js App Router with Server Actions                  | One deployable unit; mutations run server-side close to validation and auth, no separate API service to secure.           |
| Supabase with RLS as the final authority                | Even a bug in a Server Action cannot read another restaurant's data. Column grants hide order amounts from kitchen staff. |
| Postgres functions for money workflows                  | Invoice numbering, totals and payment settlement must be atomic and race-free across concurrent cashiers.                 |
| User JWT, no service-role key in the app                | Removes the most dangerous secret from the runtime entirely. Staff onboarding uses invitations instead of admin APIs.     |
| Integer minor units for money                           | Eliminates floating-point rounding errors; one tested `calculateBill` for previews, mirrored by the DB.                   |
| Feature-sliced folders (`src/features/<module>`)        | Each module owns its schemas, actions, queries and UI; routes stay thin; modules can be built and tested independently.   |
| Zustand only for client UI state                        | POS cart needs fast local updates; server data stays server-owned to avoid stale caches.                                  |
| shadcn/ui (Radix, Nova preset) + Tailwind v4 tokens     | Accessible primitives we own in-repo; brand colours change in one place (`globals.css`).                                  |
| jsPDF in a route handler for invoices                   | The PDF is built server-side from the authorized, immutable invoice row and snapshot, never from client totals.           |
| Module registry (`src/lib/modules.ts`) gates navigation | Enforces "no unfinished navigation": a route appears only when marked `done`.                                             |

## Authentication and tenancy

- **Proxy (`src/proxy.ts`)** runs on every page request: refreshes the Supabase session cookie,
  sends signed-out users to `/login?next=…` and signed-in users away from `/login`/`/signup`.
  It is an optimistic check only; pages and actions re-verify.
- **Session (`src/lib/auth/session.ts`)**: `getSessionUser()` uses `auth.getClaims()`. The project
  signs JWTs with ES256, so verification is local against the cached JWKS (no network per request).
  `getAppContext()` loads active memberships and picks the active restaurant from an httpOnly
  cookie, validated against membership. All helpers are memoised per request with React `cache`.
- **Guards:** pages call `requireAppContext()` (redirects to login/onboarding) and check
  `can(role, permission)`; Server Actions call `authorize(permission)` and return an error instead
  of redirecting.
- **Onboarding:** a user without a membership is sent to `/onboarding`, which calls the
  `create_restaurant` RPC (restaurant + owner membership + counters in one transaction).
- **Email confirmation:** `/auth/callback` exchanges the PKCE code (or verifies `token_hash`), then
  accepts pending staff invitations.

## Request lifecycle for a mutation

1. Client form (React Hook Form + shared Zod schema) validates for UX.
2. Server Action re-parses the raw input with the same schema (`parseInput`), returning field errors on failure.
3. `authorize(permission)` resolves the verified user, active restaurant and role; rejects with a clear message if not allowed.
4. Executes a query or RPC with the user's session; RLS re-checks (an update RLS filters out returns 0 rows and is reported as a permission error).
5. Database triggers write the audit log for sensitive tables; the action calls `revalidatePath` and returns `ok(data)`.
6. Client shows a Sonner toast; errors are always surfaced.

## Environments

| Env        | Supabase                              | Hosting           |
| ---------- | ------------------------------------- | ----------------- |
| Local      | Hosted project `jkoccqlnzsbrbkpmmtug` | `npm run dev`     |
| Production | Same project (assessment deployment)  | Vercel production |

Environment variables are validated by `src/lib/env.ts`; missing config produces an actionable message rather than a crash.

## Kitchen updates

The kitchen display refreshes every 15 seconds while visible (and on focus/reconnect) using
`router.refresh()`; Supabase Realtime is not used. Ticket moves go through `set_ticket_status`.

## Observability

`/api/health` reports app version and Supabase reachability (200 when healthy, 503 when degraded). Errors are logged server-side with `console.error` (visible in Vercel logs) and shown to users with a reference digest.
