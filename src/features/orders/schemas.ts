import { z } from "zod";

export const ORDER_TYPES = ["dine_in", "takeaway", "delivery"] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

export const MAX_QUANTITY = 99;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

export const orderLineSchema = z.object({
  menuItemId: z.uuid(),
  quantity: z
    .number({ error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(MAX_QUANTITY, `Quantity cannot exceed ${MAX_QUANTITY}`),
  notes: z.string().trim().max(200, "Notes must be 200 characters or fewer"),
});

/**
 * What the POS sends to the server. It deliberately carries no prices: the database prices
 * every line from the menu.
 */
export const saveOrderSchema = z
  .object({
    orderId: z.uuid().nullable(),
    requestId: z.uuid(),
    type: z.enum(ORDER_TYPES),
    tableId: z.uuid().nullable(),
    guests: z.number().int().min(1, "At least 1 guest").max(100, "At most 100 guests").nullable(),
    customerName: z.string().trim().max(120, "Name must be 120 characters or fewer"),
    customerPhone: z
      .string()
      .trim()
      .refine((v) => v === "" || PHONE.test(v), "Enter a valid phone number"),
    deliveryAddress: z.string().trim().max(500, "Address must be 500 characters or fewer"),
    notes: z.string().trim().max(500, "Notes must be 500 characters or fewer"),
    lines: z.array(orderLineSchema).max(100, "An order can have at most 100 lines"),
    action: z.enum(["save", "hold", "send"]),
  })
  .superRefine((v, ctx) => {
    if (v.orderId === null) {
      if (v.lines.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["lines"],
          message: "Add at least one item to the order",
        });
      }
      if (v.type === "dine_in" && !v.tableId) {
        ctx.addIssue({
          code: "custom",
          path: ["tableId"],
          message: "Choose a table for dine-in orders",
        });
      }
      if (v.type !== "dine_in" && v.tableId) {
        ctx.addIssue({
          code: "custom",
          path: ["tableId"],
          message: "Only dine-in orders use a table",
        });
      }
      if (v.type === "delivery") {
        if (!v.customerName)
          ctx.addIssue({
            code: "custom",
            path: ["customerName"],
            message: "Customer name is required for delivery",
          });
        if (!v.customerPhone)
          ctx.addIssue({
            code: "custom",
            path: ["customerPhone"],
            message: "Phone number is required for delivery",
          });
        if (!v.deliveryAddress)
          ctx.addIssue({
            code: "custom",
            path: ["deliveryAddress"],
            message: "Delivery address is required",
          });
      }
    }
  });

export type SaveOrderInput = z.input<typeof saveOrderSchema>;

export const cancelOrderSchema = z.object({
  orderId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(3, "Enter a reason of at least 3 characters")
    .max(300, "Reason must be 300 characters or fewer"),
});

export const cancelOrderItemSchema = z.object({
  itemId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(3, "Enter a reason of at least 3 characters")
    .max(300, "Reason must be 300 characters or fewer"),
});

export const sendToKitchenSchema = z.object({ orderId: z.uuid() });

export const ORDER_STATUS_FILTERS = [
  "all",
  "active",
  "held",
  "billed",
  "paid",
  "cancelled",
] as const;
export const ORDER_RANGE_FILTERS = ["today", "7d", "30d", "all"] as const;

export const ordersFilterSchema = z.object({
  q: z.string().trim().max(60).catch(""),
  status: z.enum(ORDER_STATUS_FILTERS).catch("all"),
  type: z.enum(["all", ...ORDER_TYPES]).catch("all"),
  range: z.enum(ORDER_RANGE_FILTERS).catch("today"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type OrdersFilter = z.infer<typeof ordersFilterSchema>;
export const ORDERS_PAGE_SIZE = 20;
