import { type BillTotals, calculateBill, parseMajorToMinor } from "@/lib/money";

import { type DiscountInput, looksLikeCardNumber, MAX_AMOUNT, type PaymentMethod } from "./schemas";

export type DiscountMode = "none" | "percent" | "flat";

export type PaymentRow = {
  key: string;
  method: PaymentMethod;
  amount: string;
  received: string;
  reference: string;
};

export type SettlePayment = {
  method: PaymentMethod;
  amount: number;
  tendered?: number;
  reference?: string;
};

type Line = { unitPrice: number; quantity: number };
type Rates = { taxRateBps: number; serviceChargeBps: number };

/** Parses the discount box: percent accepts "10" or "12.5", flat accepts rupees like "49.50". */
export function parseDiscount(
  mode: DiscountMode,
  value: string,
): { discount: DiscountInput | null; error?: string } {
  if (mode === "none" || value.trim() === "") return { discount: null };
  const parsed = parseMajorToMinor(value);
  if (mode === "percent") {
    if (parsed === null) return { discount: null, error: "Enter a percentage like 10 or 12.5" };
    if (parsed > 10_000) return { discount: null, error: "A discount can't be more than 100%" };
    return { discount: { type: "percent", bps: parsed } };
  }
  if (parsed === null) return { discount: null, error: "Enter an amount like 50 or 49.50" };
  return { discount: { type: "flat", amount: parsed } };
}

/** Estimated bill using the same rules as the database settlement. */
export function computeCheckout(
  lines: Line[],
  rates: Rates,
  mode: DiscountMode,
  value: string,
): { discount: DiscountInput | null; discountError?: string; totals: BillTotals } {
  const { discount, error } = parseDiscount(mode, value);
  const base = { lines, taxRateBps: rates.taxRateBps, serviceChargeBps: rates.serviceChargeBps };
  if (error) return { discount: null, discountError: error, totals: calculateBill(base) };
  try {
    return { discount, totals: calculateBill({ ...base, discount: discount ?? undefined }) };
  } catch {
    return {
      discount: null,
      discountError: "The discount can't be more than the subtotal",
      totals: calculateBill(base),
    };
  }
}

function parseAmount(value: string): number | null {
  const parsed = parseMajorToMinor(value);
  return parsed !== null && parsed <= MAX_AMOUNT ? parsed : null;
}

/**
 * Turns the payment rows into the settlement payload. Errors are keyed like the server's field
 * paths (payments.0.amount, payments.0.tendered, payments.0.reference, payments).
 */
export function buildPayments(
  rows: PaymentRow[],
  total: number,
  split: boolean,
): { payments: SettlePayment[]; errors: Record<string, string>; remaining: number } {
  const errors: Record<string, string> = {};
  if (total === 0) return { payments: [], errors, remaining: 0 };

  const active = split ? rows : rows.slice(0, 1);
  const payments: SettlePayment[] = [];
  let sum = 0;
  active.forEach((row, i) => {
    const amount = split ? parseAmount(row.amount) : total;
    if (amount === null || amount <= 0) {
      errors[`payments.${i}.amount`] = "Enter an amount";
      return;
    }
    sum += amount;
    const payment: SettlePayment = { method: row.method, amount };
    if (row.method === "cash") {
      if (row.received.trim()) {
        const received = parseAmount(row.received);
        if (received === null) errors[`payments.${i}.tendered`] = "Enter the cash received";
        else if (received < amount)
          errors[`payments.${i}.tendered`] = "Cash received is less than the amount";
        else payment.tendered = received;
      }
    } else if (row.reference.trim()) {
      const reference = row.reference.trim();
      if (reference.length > 40) errors[`payments.${i}.reference`] = "Keep it under 40 characters";
      else if (looksLikeCardNumber(reference))
        errors[`payments.${i}.reference`] =
          "Don't enter card numbers. Use the last 4 digits or the approval code.";
      else payment.reference = reference;
    }
    payments.push(payment);
  });

  const methods = active.map((r) => r.method);
  if (new Set(methods).size !== methods.length) {
    errors.payments = "Use each payment method only once";
  } else if (split && Object.keys(errors).length === 0 && sum !== total) {
    errors.payments = "Split amounts must add up exactly to the amount payable";
  }
  return { payments, errors, remaining: total - sum };
}

/** Quick cash amounts: exact, then the next ₹100, ₹500 and ₹2,000 above the total. */
export function cashSuggestions(total: number): number[] {
  if (total <= 0) return [];
  const up = (step: number) => Math.ceil(total / step) * step;
  const values = [total, up(10_000), up(50_000), up(200_000)];
  return [...new Set(values)].filter((v, i) => i === 0 || v > total).slice(0, 4);
}
