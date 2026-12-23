import { z } from "zod";

import { DEFAULT_CURRENCY, DEFAULT_LOCALE } from "@/lib/constants";

/**
 * All monetary values are integers in minor units (paise for INR) to avoid
 * floating-point drift. Rates are integers in basis points (500 = 5%).
 */

export function toMinor(major: number): number {
  if (!Number.isFinite(major)) throw new Error("Amount must be a finite number");
  return Math.round(major * 100);
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

export function formatMoney(
  minor: number,
  currency: string = DEFAULT_CURRENCY,
  locale: string = DEFAULT_LOCALE,
): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(fromMinor(minor));
}

function applyBps(amount: number, bps: number): number {
  return Math.round((amount * bps) / 10_000);
}

const lineSchema = z.object({
  unitPrice: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
});

const discountSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("percent"), bps: z.number().int().min(0).max(10_000) }),
  z.object({ type: z.literal("flat"), amount: z.number().int().nonnegative() }),
]);

export const billInputSchema = z.object({
  lines: z.array(lineSchema),
  taxRateBps: z.number().int().min(0).max(10_000),
  serviceChargeBps: z.number().int().min(0).max(10_000).default(0),
  discount: discountSchema.optional(),
});

export type BillInput = z.input<typeof billInputSchema>;

export type BillTotals = {
  subtotal: number;
  discount: number;
  serviceCharge: number;
  taxableAmount: number;
  tax: number;
  total: number;
};

/**
 * Discount is applied before service charge and tax; tax is levied on the
 * discounted subtotal plus service charge.
 */
export function calculateBill(input: BillInput): BillTotals {
  const { lines, taxRateBps, serviceChargeBps, discount } = billInputSchema.parse(input);

  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  let discountAmount = 0;
  if (discount?.type === "percent") discountAmount = applyBps(subtotal, discount.bps);
  if (discount?.type === "flat") {
    if (discount.amount > subtotal) throw new Error("Discount cannot exceed the subtotal");
    discountAmount = discount.amount;
  }

  const discounted = subtotal - discountAmount;
  const serviceCharge = applyBps(discounted, serviceChargeBps);
  const taxableAmount = discounted + serviceCharge;
  const tax = applyBps(taxableAmount, taxRateBps);

  return {
    subtotal,
    discount: discountAmount,
    serviceCharge,
    taxableAmount,
    tax,
    total: taxableAmount + tax,
  };
}
