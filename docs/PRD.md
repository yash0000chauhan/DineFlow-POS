# DineFlow POS — Product Requirements

## Problem

Small and mid-size restaurants juggle paper KOTs, a separate billing app and spreadsheets for sales.
Orders get lost between floor and kitchen, bills are miscalculated, and owners lack a reliable view of the day.

## Goal

One web application, usable on desktop, tablet and phone, that takes an order from table to kitchen to
paid invoice with correct totals, and gives owners trustworthy reports built only from real transactions.

## Users & roles

| Role    | Primary jobs                                                                   |
| ------- | ------------------------------------------------------------------------------ |
| Owner   | Configure restaurant, menu, tax; manage staff; view all reports; void invoices |
| Manager | Daily operations, menu/table changes, reports, discounts                       |
| Cashier | POS, billing, record payments, print/download invoices                         |
| Waiter  | Take orders on tablet/phone, manage table status                               |
| Kitchen | Kitchen display: accept, prepare, mark ready                                   |

## Scope

### P0 (must ship)

1. **Authentication** — email/password via Supabase Auth, protected routes, sign-out, restaurant onboarding.
2. **Dashboard** — today's sales, order count, average bill, open tables, live orders, top items; all from DB.
3. **Point of Sale** — category/menu grid with search, cart with quantity and notes, dine-in/takeaway, attach table, send to kitchen.
4. **Table management** — floor list/grid by area, status (available/occupied/reserved/cleaning), open the table's order.
5. **Order management** — list/filter orders by status/type/date, view detail, add items, cancel with reason.
6. **Kitchen display** — realtime tickets grouped by KOT, status transitions, elapsed-time indicator.
7. **Billing** — discount (percent/flat), service charge, tax, server-computed totals.
8. **Payment recording** — cash/card/UPI/other, split payments, change due for cash; no gateway simulation.
9. **Invoices** — sequential numbering, list/search, PDF download (jsPDF), void with reason.
10. **Menu management** — categories and items CRUD, availability toggle, veg flag, price validation.
11. **Reports** — sales by day, by item, by category, by payment method, date-range filters, CSV export.
12. **Restaurant settings** — profile, GSTIN, tax rate, service charge, invoice prefix, receipt footer.

### P1

Inventory (stock levels, movements, low-stock alerts) · Customers (directory, order history) ·
Staff management (invite, role change, deactivate) · Audit logs (viewer with filters).

### P2

AI business insights — LLM summary of real aggregated report data with explicit data window; disabled with an explanation when no API key is configured.

## Non-functional requirements

- Responsive at 375 / 768 / 1280+ px; touch targets ≥ 40px on POS and kitchen.
- Authorization enforced server-side and by RLS. All inputs validated with Zod.
- Correct money: integer paise, deterministic rounding, server-authoritative totals.
- p95 page interaction < 300 ms on POS for a 200-item menu.
- Accessible: labelled inputs, keyboard navigable, WCAG AA contrast.

## Out of scope

Online payment processing, third-party delivery integrations, hardware printer drivers (browser print/PDF is used), multi-currency per bill.

## Success criteria

A cashier can take a dine-in order, the kitchen sees it live, the bill is settled with a split payment, the invoice PDF downloads, and the dashboard and reports reflect it — all covered by an automated E2E test.
