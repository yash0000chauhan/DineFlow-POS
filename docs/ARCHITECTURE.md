# DineFlow POS — Architecture

## Overview

```
Browser (React 19 client components, Zustand cart, Supabase Realtime)
   │  Server Actions / RSC requests (cookies carry Supabase session)
   ▼
Next.js 16 App Router on Vercel
   ├─ src/proxy.ts           refresh session, redirect unauthenticated users
   ├─ Server Components      reads via features/*/queries.ts
   ├─ Server Actions         Zod validate → role check → Supabase query/RPC → revalidatePath
   └─ Route Handlers         /api/health, PDF/CSV exports
   │  PostgREST + RPC with the user's JWT (never the service role)
   ▼
Supabase: Postgres (RLS on every table, atomic functions) · Auth · Realtime
```

## Key decisions

| Decision                                                | Rationale                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Next.js App Router with Server Actions                  | One deployable unit; mutations run server-side close to validation and auth, no separate API service to secure.         |
| Supabase with RLS as the final authority                | Even a bug in a Server Action cannot read another restaurant's data; the browser client is safe to use for Realtime.    |
| Postgres functions for money workflows                  | Invoice numbering, totals and payment settlement must be atomic and race-free across concurrent cashiers.               |
| User JWT, no service-role key in the app                | Removes the most dangerous secret from the runtime entirely. Staff onboarding uses invitations instead of admin APIs.   |
| Integer minor units for money                           | Eliminates floating-point rounding errors; one tested `calculateBill` for previews, mirrored by the DB.                 |
| Feature-sliced folders (`src/features/<module>`)        | Each module owns its schemas, actions, queries and UI; routes stay thin; modules can be built and tested independently. |
| Zustand only for client UI state                        | POS cart needs fast local updates; server data stays server-owned to avoid stale caches.                                |
| shadcn/ui (Radix, Nova preset) + Tailwind v4 tokens     | Accessible primitives we own in-repo; brand colours change in one place (`globals.css`).                                |
| jsPDF on the client for invoices                        | No server PDF runtime needed on Vercel; data comes from the invoice snapshot so the PDF matches the record.             |
| Module registry (`src/lib/modules.ts`) gates navigation | Enforces "no unfinished navigation": a route appears only when marked `done`.                                           |

## Request lifecycle for a mutation

1. Client form (React Hook Form + shared Zod schema) validates for UX.
2. Server Action re-parses with the same schema (`safeParse`), returns `ActionResult` field errors on failure.
3. Action loads the user (`auth.getUser()`), resolves membership/role, rejects with a clear message if not allowed.
4. Executes a query or RPC with the user's session; RLS re-checks.
5. Writes an audit log for sensitive actions, calls `revalidatePath`, returns `ok(data)`.
6. Client shows a Sonner toast; errors are always surfaced.

## Environments

| Env        | Supabase                                 | Hosting                           |
| ---------- | ---------------------------------------- | --------------------------------- |
| Local      | Hosted dev project (or `supabase start`) | `npm run dev`                     |
| Preview    | Same dev project                         | Vercel preview deployments per PR |
| Production | Production project                       | Vercel production                 |

Environment variables are validated by `src/lib/env.ts`; missing config produces an actionable message rather than a crash.

## Observability

`/api/health` reports app version and Supabase reachability (200 when healthy, 503 when degraded). Errors are logged server-side with `console.error` (visible in Vercel logs) and shown to users with a reference digest.
