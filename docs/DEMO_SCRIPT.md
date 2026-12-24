# DineFlow POS — Five-Minute Demo

Browser only; no terminal or database access needed. Use two windows (one private) so the cashier
and kitchen can be signed in at the same time. Accounts are listed in `docs/SUBMISSION.md`.

Before starting: pick a free table (green "Available") on **Tables**.

## Minute 1 — Login, dashboard, architecture

1. Open the login URL and sign in as the **manager**.
2. Dashboard: choose **Last 30 days** — revenue, completed orders, average order value, payment
   mix, best sellers, recent orders. Point out every figure is computed in Postgres
   (`dashboard_metrics`) from real invoices.
3. One sentence on architecture: Next.js Server Actions → Supabase with Row Level Security;
   money and multi-row work runs in atomic Postgres functions.

## Minute 2 — Menu, tables, POS

1. **Menu**: categories, photos, veg/non-veg marks, availability toggle (show only, don't save).
2. **Tables**: live status from open orders; occupied tables show order number and value.
3. Sign out; sign in as the **cashier**. **Tables** → a free table → **Start order**.
4. In the POS add two dishes, increase one quantity, open **Note** and type "Less spicy".

## Minute 3 — Order and kitchen

1. Click **Send to kitchen** — note the toast "Order #… sent to the kitchen (KOT …)".
2. In the second window sign in as **kitchen** → **Kitchen Display**: the ticket appears in
   **New** with the note highlighted and no prices. Click **Start preparing**, then **Mark ready**.
3. Back as cashier: **Tables** → the table → **Open order**, add one more item, **Send to
   kitchen**. The kitchen display (Refresh) shows a second ticket with only the new item.

## Minute 4 — Discount, tax, payment, PDF

1. Cashier: **Tables** → the table → **Bill**.
2. Discount **Percent** `10`, reason "Regular guest"; point out subtotal, discount, tax rows and
   the large **Amount payable**.
3. Payment **Cash**, tap a quick amount (e.g. ₹1,000) → **Change to return** appears.
   (Optionally show **Split between methods**.)
4. **Confirm payment** → success screen with invoice number, amount, method and change.
5. **Download invoice** (A4 PDF) and **Print receipt** (compact receipt; navigation hidden).
6. **Tables**: the table is **Available** again; the kitchen ticket stays until **Mark served**.

## Minute 5 — Reports, security, deployment

1. Sign in as the **manager** → **Reports**: Today shows the new sale; **Last 30 days** shows the
   history. Walk through "How the total is made up" (gross → discounts → net → service charge →
   tax → total billed = payments collected) and click **Export CSV**.
2. **Invoices**: search by the invoice number from step 4.
3. Security in one breath: roles enforced in Server Actions and again in the database (RLS, column
   grants — the kitchen cannot read prices even through the API), invoices and payments are
   immutable, checkout is idempotent and safe against double clicks.
4. Deployment: Vercel + Supabase; `/api/health` shows the database is reachable.
