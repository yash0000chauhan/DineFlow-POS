# DineFlow POS

Restaurant billing and management web application: point of sale, tables, orders, kitchen display,
checkout with payment recording, invoices (PDF and print), menu management, dashboard, sales
reports and settings — multi-restaurant and role-based.

Built as an individual 24-hour technical assessment for **GURU AI TECHNOLOGIES**: a complete,
tested and publicly deployed restaurant billing system.

|                      |                                                                                |
| -------------------- | ------------------------------------------------------------------------------ |
| **Live application** | https://dineflow-pos-ten.vercel.app                                            |
| **Login**            | https://dineflow-pos-ten.vercel.app/login                                      |
| **Source**           | https://github.com/yash0000chauhan/DineFlow-POS                                |
| **Demo accounts**    | See [docs/SUBMISSION.md](docs/SUBMISSION.md) (passwords are shared separately) |

> **Payments are recorded, not processed.** Cashiers record how a guest paid (cash, UPI, card or a
> split). DineFlow never charges a card or UPI account and stores no card numbers, CVVs or PINs.

![Dashboard](docs/screenshots/final/02-dashboard.jpg)

| POS                                               | Checkout                                            | Kitchen display                                          |
| ------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| ![POS](docs/screenshots/final/05-pos.jpg)         | ![Checkout](docs/screenshots/final/06-checkout.jpg) | ![Kitchen](docs/screenshots/final/08-kitchen.jpg)        |
| **Invoice**                                       | **Sales reports**                                   | **Mobile checkout**                                      |
| ![Invoice](docs/screenshots/final/07-invoice.jpg) | ![Reports](docs/screenshots/final/09-reports.jpg)   | ![Mobile](docs/screenshots/final/11-checkout-mobile.jpg) |

## Features

- **Point of sale** — menu with photos, search and categories; cart with quantities and
  preparation notes; dine-in (table), takeaway and delivery (customer details); save, hold, send to
  kitchen; resume open orders; mobile bottom-sheet cart.
- **Tables** — live floor (status comes from open orders), start/open/bill an order, manage tables.
- **Orders** — searchable, filterable history; order details; cancel with a reason; managers can
  void items already sent to the kitchen.
- **Kitchen display** — New → Preparing → Ready → Served per kitchen ticket (KOT), elapsed time,
  delay highlight, preparation notes, voided items and cancelled orders. No prices are shown or
  readable by kitchen staff.
- **Checkout** — discount (percent or rupees, reason required), service charge, tax (CGST/SGST
  split when a GSTIN is configured), cash with change, UPI/card with reference, split payments,
  clear explanations when an order can't be billed, success screen.
- **Invoices** — history with search and filters, invoice view, A4 PDF download, compact print
  receipt; issued invoices and payments are immutable.
- **Dashboard** — revenue, completed orders, average order value, occupancy, trend, payment mix,
  best sellers, recent orders, low stock.
- **Sales reports** — today, yesterday, 7/30 days or a custom range; gross sales, discounts, net
  sales, service charge, tax, total billed, payments collected, order types, payment methods, best
  sellers, trend, transactions and CSV export.
- **Menu and settings** — categories, items with photos, availability, archive; restaurant
  details, tax and service-charge rates, invoice prefix, receipt footer.

## Technology

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript (strict) · Tailwind CSS v4 ·
shadcn/ui · Supabase (Postgres, Auth, Storage) · Zod · React Hook Form · Zustand · Recharts ·
jsPDF · Lucide · Sonner · Vitest · Playwright · Vercel.

## Architecture

```
Browser ── Server Components / Server Actions / Route Handlers (Next.js on Vercel)
                    │  user's JWT only (no service-role key in the app)
                    ▼
            Supabase Postgres: RLS on every table, column grants,
            SECURITY DEFINER functions for every money or multi-row write
```

- Feature folders in `src/features/<module>` (schemas, actions, queries, components).
- Every Server Action: Zod `safeParse` → `authorize(permission)` → query/RPC → `ActionResult`.
- Money-critical work runs in Postgres functions: `save_order`, `send_order_to_kitchen`,
  `cancel_order`, `cancel_order_item`, `settle_order`, `set_ticket_status`.
- Analytics: `dashboard_metrics` and `sales_report` aggregate real invoice and payment rows.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DATABASE.md](docs/DATABASE.md) ·
[docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md).

## Roles

| Capability                                   | Owner | Manager | Cashier | Waiter |   Kitchen   |
| -------------------------------------------- | :---: | :-----: | :-----: | :----: | :---------: |
| Dashboard (money figures)                    |   ✓   |    ✓    |    ✓    |   –    |      –      |
| POS, tables, orders                          |   ✓   |    ✓    |    ✓    |   ✓    | view orders |
| Order amounts                                |   ✓   |    ✓    |    ✓    |   ✓    |      –      |
| Checkout, invoices                           |   ✓   |    ✓    |    ✓    |   –    |      –      |
| Kitchen display                              |   ✓   |    ✓    |    –    |   –    |      ✓      |
| Void sent items, cancel sent orders          |   ✓   |    ✓    |    –    |   –    |      –      |
| Menu and table management, settings, reports |   ✓   |    ✓    |    –    |   –    |      –      |

The same rules are enforced in Server Actions and in the database (RLS, column grants, role checks
inside functions). See `src/lib/auth/permissions.ts`.

## Financial rules

All amounts are integer paise; rates are basis points (500 = 5%). For every bill:

1. Subtotal = sum of quantity × unit price (prices copied onto the order line when it was added).
2. Discount = `round(subtotal × percent)` or a flat amount ≤ subtotal.
3. Service charge = `round((subtotal − discount) × rate)`.
4. Tax = `round((subtotal − discount + service charge) × rate)`.
5. Total = subtotal − discount + service charge + tax.

Each step rounds half-up to the paisa. `calculateBill` (`src/lib/money.ts`) and `settle_order`
use the same rules and are parity-tested. Example: ₹1,000 with 10% off and 5% tax → ₹100
discount, ₹45 tax, ₹945 payable; ₹1,000 cash → ₹55 change. Payments must add up exactly to the
total. The tax is shown as CGST + SGST halves only when the restaurant has a GSTIN; DineFlow does
not claim statutory GST compliance.

## Local setup

Requirements: Node.js 22+, a Supabase project, the Supabase CLI (via `npx`).

```bash
npm install
cp .env.example .env.local        # fill in the values (see below)
npx supabase link --project-ref <your-project-ref>
npm run db:push -- --yes          # apply supabase/migrations
npm run db:seed                   # demo restaurants, menu, history and accounts (idempotent)
npm run dev                       # http://localhost:3000
```

Environment variables (names only; never commit values):

| Variable                                 | Used by                                    |
| ---------------------------------------- | ------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`               | app (browser and server)                   |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`   | app (browser and server)                   |
| `NEXT_PUBLIC_SITE_URL`                   | auth email links (set to the deployed URL) |
| `SUPABASE_PROJECT_REF`                   | guard for the `db:*` scripts               |
| `DEMO_PASSWORD`, `DEMO_PRIVATE_PASSWORD` | seeds and tests only                       |

`npm run db:*` scripts refuse to run unless the linked project matches `SUPABASE_PROJECT_REF`.
Seeds never overwrite existing accounts or passwords; `npm run db:rotate-passwords -- --confirm`
rotates demo passwords explicitly.

## Tests

| Command                                                    | What it runs                                                                     |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run check`                                            | typecheck, ESLint, Vitest unit tests                                             |
| `npm run format:check`                                     | Prettier                                                                         |
| `npm run build`                                            | production build                                                                 |
| `npm run test:integration`                                 | database tests against Supabase with real accounts (RLS, money, concurrency)     |
| `npm run test:e2e`                                         | Playwright, desktop 1440 px and Pixel 7 (builds and starts the app on port 3100) |
| `E2E_CROSS_BROWSER=1 npx playwright test --project=webkit` | smoke tests in WebKit                                                            |
| `npm run db:advisors`                                      | Supabase security and performance advisors                                       |

Data-changing tests use an isolated QA restaurant; the demo restaurant is only read. Latest
results: [docs/FINAL_QA_REPORT.md](docs/FINAL_QA_REPORT.md) and
[docs/RELEASE_ACCEPTANCE.md](docs/RELEASE_ACCEPTANCE.md).

## Deployment

Vercel (Hobby plan) builds the repository with the default Next.js settings.

1. Import the GitHub repository in Vercel.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
   `NEXT_PUBLIC_SITE_URL` (the production URL) for Production.
3. In Supabase → Authentication → URL configuration, set the Site URL to the production URL and
   add `<production URL>/auth/callback` to Redirect URLs.
4. Check `GET /api/health` returns `"supabase": "reachable"`.

## Security

- Row Level Security on every table, scoped by restaurant membership; `anon` has no table access.
- Column grants keep `order_items.unit_price` and `orders.subtotal` away from kitchen staff;
  amounts are served by role-checked functions.
- Server Actions and route handlers validate input with Zod and check roles; the database checks
  again. No service-role key in the application.
- Invoices and payments cannot be updated or deleted (triggers); settlement is idempotent and
  locks the order.
- Security headers in `next.config.ts`; `next=` redirects are same-origin only.

## Known limitations

- Payment recording only (no gateway); no refunds, credit notes or invoice voiding in the UI.
- Kitchen display polls every 15 seconds (no Supabase Realtime).
- PDF uses a Latin-only built-in font: ₹ appears as "INR" and non-Latin item names as "?".
- Invoice line order follows insertion order (deterministic, but not guaranteed cart order).
- No inventory movements, customer, staff-invitation, audit-log or AI screens (planned modules).
- Tested in Chromium and WebKit; Firefox not tested.

More in [docs/PROGRESS.md](docs/PROGRESS.md) and [docs/HANDOVER.md](docs/HANDOVER.md).
