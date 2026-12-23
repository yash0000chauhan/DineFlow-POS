import { z } from "zod";

export const PAYMENT_METHODS = ["cash", "upi", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod | "other", string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  other: "Other",
};

/** ₹100 crore in paise; far above any restaurant bill, well inside safe integers. */
export const MAX_AMOUNT = 100_000_000_000;
export const MAX_PAYMENTS = 3;

const CARD_NUMBER = /\d{13,}/;

/** True when a reference looks like a full card number (13+ digits, ignoring spaces/dashes). */
export function looksLikeCardNumber(reference: string): boolean {
  return CARD_NUMBER.test(reference.replace(/[\s-]/g, ""));
}

const amountSchema = z
  .number({ error: "Enter an amount" })
  .int("Amounts are in whole paise")
  .positive("Amount must be more than zero")
  .max(MAX_AMOUNT, "Amount is too large");

export const paymentSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS, { error: "Choose cash, UPI or card" }),
    amount: amountSchema,
    tendered: z.number().int().nonnegative().max(MAX_AMOUNT).optional(),
    reference: z
      .string()
      .trim()
      .max(40, "Reference must be 40 characters or fewer")
      .refine((v) => !looksLikeCardNumber(v), {
        message: "Don't enter card numbers. Use the last 4 digits or the approval code.",
      })
      .optional(),
  })
  .superRefine((p, ctx) => {
    if (p.method === "cash" && p.tendered !== undefined && p.tendered < p.amount) {
      ctx.addIssue({
        code: "custom",
        path: ["tendered"],
        message: "Cash received is less than the amount",
      });
    }
    if (p.method !== "cash" && p.tendered !== undefined) {
      ctx.addIssue({ code: "custom", path: ["tendered"], message: "Only cash has change" });
    }
    if (p.method === "cash" && p.reference) {
      ctx.addIssue({ code: "custom", path: ["reference"], message: "Cash has no reference" });
    }
  });

export const discountSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("percent"), bps: z.number().int().min(0).max(10_000) }),
  z.object({ type: z.literal("flat"), amount: z.number().int().min(0).max(MAX_AMOUNT) }),
]);
export type DiscountInput = z.infer<typeof discountSchema>;

export const settleSchema = z
  .object({
    orderId: z.uuid(),
    requestId: z.uuid(),
    discount: discountSchema.nullable(),
    discountReason: z.string().trim().max(120, "Keep the reason under 120 characters").default(""),
    payments: z.array(paymentSchema).max(MAX_PAYMENTS, "Use at most three payment methods"),
  })
  .superRefine((v, ctx) => {
    const discounted =
      v.discount !== null &&
      (v.discount.type === "percent" ? v.discount.bps : v.discount.amount) > 0;
    if (discounted && v.discountReason.length < 3) {
      ctx.addIssue({
        code: "custom",
        path: ["discountReason"],
        message: "Add a short reason for the discount",
      });
    }
    const methods = v.payments.map((p) => p.method);
    if (new Set(methods).size !== methods.length) {
      ctx.addIssue({
        code: "custom",
        path: ["payments"],
        message: "Use each payment method only once",
      });
    }
  });
export type SettleInput = z.input<typeof settleSchema>;

export const INVOICE_RANGE_FILTERS = ["today", "7d", "30d", "all"] as const;
export const INVOICE_METHOD_FILTERS = ["all", ...PAYMENT_METHODS] as const;
export const INVOICES_PAGE_SIZE = 20;

export const invoicesFilterSchema = z.object({
  q: z
    .string()
    .trim()
    .max(30)
    .transform((v) => v.replace(/[^A-Za-z0-9-]/g, ""))
    .catch(""),
  range: z.enum(INVOICE_RANGE_FILTERS).catch("30d"),
  method: z.enum(INVOICE_METHOD_FILTERS).catch("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type InvoicesFilter = z.infer<typeof invoicesFilterSchema>;
