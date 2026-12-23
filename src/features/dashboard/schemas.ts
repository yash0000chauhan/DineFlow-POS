import { z } from "zod";

export const DASHBOARD_RANGES = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
] as const;

export type DashboardRange = (typeof DASHBOARD_RANGES)[number]["key"];

export const dashboardRangeSchema = z.enum(["today", "yesterday", "7d", "30d"]).catch("today");

const orderType = z.enum(["dine_in", "takeaway", "delivery"]);
const orderStatus = z.enum(["open", "billed", "paid", "cancelled"]);
const paymentMethod = z.enum(["cash", "card", "upi", "other"]);

export const dashboardMetricsSchema = z.object({
  range: z.object({
    key: z.enum(["today", "yesterday", "7d", "30d"]),
    start: z.string(),
    end: z.string(),
    bucket: z.enum(["hour", "day"]),
    timezone: z.string(),
  }),
  can_view_finance: z.boolean(),
  summary: z.object({
    completed_orders: z.number(),
    revenue: z.number().nullable(),
    invoice_count: z.number().nullable(),
    average_order_value: z.number().nullable(),
    open_orders: z.number(),
    tables_total: z.number(),
    tables_occupied: z.number(),
  }),
  trend: z.array(
    z.object({ bucket: z.string(), revenue: z.number().nullable(), orders: z.number() }),
  ),
  top_items: z.array(
    z.object({
      name: z.string(),
      menu_item_id: z.string().nullable(),
      image_url: z.string().nullable(),
      is_veg: z.boolean().nullable(),
      quantity: z.number(),
      revenue: z.number().nullable(),
    }),
  ),
  payment_methods: z.array(
    z.object({ method: paymentMethod, amount: z.number(), count: z.number() }),
  ),
  recent_orders: z.array(
    z.object({
      id: z.string(),
      order_number: z.number(),
      type: orderType,
      status: orderStatus,
      created_at: z.string(),
      closed_at: z.string().nullable(),
      table_label: z.string().nullable(),
      item_count: z.number(),
      invoiced: z.boolean(),
      amount: z.number().nullable(),
    }),
  ),
});

export type DashboardMetrics = z.infer<typeof dashboardMetricsSchema>;
export type PaymentMethod = z.infer<typeof paymentMethod>;
export type OrderStatus = z.infer<typeof orderStatus>;
export type OrderType = z.infer<typeof orderType>;
