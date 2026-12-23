import { z } from "zod";

const method = z.enum(["cash", "upi", "card", "other"]);
const orderType = z.enum(["dine_in", "takeaway", "delivery"]);

/** Shape returned by the sales_report database function. */
export const salesReportSchema = z.object({
  range: z.object({
    from: z.string(),
    to: z.string(),
    timezone: z.string(),
    start: z.string(),
    end: z.string(),
    bucket: z.enum(["hour", "day"]),
  }),
  summary: z.object({
    invoice_count: z.number(),
    gross_sales: z.number(),
    discounts: z.number(),
    net_sales: z.number(),
    service_charge: z.number(),
    tax: z.number(),
    total_billed: z.number(),
    collected: z.number(),
    average_bill: z.number(),
  }),
  payment_methods: z.array(
    z.object({ method, amount: z.number(), payments: z.number(), invoices: z.number() }),
  ),
  order_types: z.array(z.object({ type: orderType, invoices: z.number(), total: z.number() })),
  top_items: z.array(z.object({ name: z.string(), quantity: z.number(), revenue: z.number() })),
  trend: z.array(z.object({ bucket: z.string(), total: z.number(), invoices: z.number() })),
});
export type SalesReport = z.infer<typeof salesReportSchema>;
