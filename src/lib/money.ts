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

/** Short form for chart axes and dense cards, e.g. ₹1.2L, ₹45K. */
export function formatMoneyCompact(
  minor: number,
  currency: string = DEFAULT_CURRENCY,
  locale: string = DEFAULT_LOCALE,
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(fromMinor(minor));
}

const RUPEE_INPUT = /^(\d{1,7})(?:\.(\d{1,2}))?$/;

/**
 * Parses a price typed by a person ("249", "249.5", "249.50") into paise using string
 * arithmetic, so no floating-point rounding is involved. Returns null if malformed.
 */
export function parseMajorToMinor(input: string): number | null {
  const match = RUPEE_INPUT.exec(input.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  return whole * 100 + fraction;
}

/** Inverse of parseMajorToMinor for prefilling inputs: 24950 → "249.50", 24900 → "249". */
export function minorToInput(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const fraction = minor % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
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

/**
 * Splits a tax amount into central and state halves (CGST/SGST). An odd paisa goes to the
 * central half, so the parts always add up to the tax exactly.
 */
export function splitTax(tax: number): { central: number; state: number } {
  if (!Number.isSafeInteger(tax) || tax < 0) throw new Error("Tax must be a non-negative integer");
  const state = Math.floor(tax / 2);
  return { central: tax - state, state };
}

/** Change to return for a cash payment, or null when the cash received does not cover it. */
export function cashChange(amount: number, received: number): number | null {
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(received)) return null;
  return received >= amount ? received - amount : null;
}
