# DineFlow POS — Submission

| Item              | Value                                                         |
| ----------------- | ------------------------------------------------------------- |
| Project           | DineFlow POS — restaurant billing and management              |
| Assessment        | GURU AI TECHNOLOGIES, 24-hour individual technical assignment |
| Application URL   | https://dineflow-pos-ten.vercel.app                           |
| Login URL         | https://dineflow-pos-ten.vercel.app/login                     |
| GitHub repository | https://github.com/yash0000chauhan/DineFlow-POS               |
| Deployment status | Live on Vercel; production smoke test passed on 2026-12-24    |

## Demo accounts (restaurant: The Urban Kitchen)

Passwords are shared separately with the hiring team and are not stored in this repository. All
four reviewer accounts use the same reviewer password.

| Role    | Email                              | Use it to                                            |
| ------- | ---------------------------------- | ---------------------------------------------------- |
| Manager | `manager@urbankitchen.example.com` | dashboard, menu, tables, reports, invoices, settings |
| Cashier | `cashier@urbankitchen.example.com` | POS, tables, checkout, invoices                      |
| Waiter  | `waiter@urbankitchen.example.com`  | POS and tables without payments                      |
| Kitchen | `kitchen@urbankitchen.example.com` | kitchen display                                      |

The Urban Kitchen is a demo restaurant with 38 menu items, 16 tables, 30 days of sales history
(Nov–Dec 2026) and four open orders. Orders and payments created by reviewers are real records.

## What is implemented

POS with dine-in/takeaway/delivery, tables, orders, kitchen display, checkout with discount,
service charge, tax, cash/UPI/card and split payment recording, immutable invoices with A4 PDF and
print receipt, dashboard, sales reports with CSV export, menu management, settings, five roles,
multi-restaurant isolation. Payments are recorded, not processed.

## Technology

Next.js 16, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Supabase (Postgres, Auth, Storage),
Zod, Zustand, Recharts, jsPDF, Vitest, Playwright, Vercel.

## Verification

See [FINAL_QA_REPORT.md](FINAL_QA_REPORT.md) and [RELEASE_ACCEPTANCE.md](RELEASE_ACCEPTANCE.md):
unit, database integration, browser (desktop, mobile, WebKit), production smoke and the final
acceptance audit, plus migrations, advisors, dependency audit and secret scan.

## Known limitations

No payment gateway (by design); no refund/credit-note/void workflow; kitchen display polls every
15 s; PDF font is Latin-only (INR label); Firefox untested; inventory, customer, staff-invitation
and audit-log screens are not built. Details in the README.
