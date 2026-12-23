import { describe, expect, it } from "vitest";

import { calculateBill, formatMoney, fromMinor, toMinor } from "@/lib/money";

describe("minor unit conversion", () => {
  it("converts rupees to paise without float drift", () => {
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(toMinor(199.99)).toBe(19_999);
    expect(fromMinor(19_999)).toBe(199.99);
  });

  it("rejects non-finite amounts", () => {
    expect(() => toMinor(Number.NaN)).toThrow();
    expect(() => toMinor(Number.POSITIVE_INFINITY)).toThrow();
  });

  it("formats INR by default", () => {
    expect(formatMoney(123_450)).toBe("₹1,234.50");
  });
});

describe("calculateBill", () => {
  const lines = [
    { unitPrice: 25_000, quantity: 2 },
    { unitPrice: 12_000, quantity: 1 },
  ];

  it("returns zeros for an empty bill", () => {
    expect(calculateBill({ lines: [], taxRateBps: 500 })).toEqual({
      subtotal: 0,
      discount: 0,
      serviceCharge: 0,
      taxableAmount: 0,
      tax: 0,
      total: 0,
    });
  });

  it("applies tax on the subtotal", () => {
    const totals = calculateBill({ lines, taxRateBps: 500 });
    expect(totals.subtotal).toBe(62_000);
    expect(totals.tax).toBe(3_100);
    expect(totals.total).toBe(65_100);
  });

  it("applies percent discount before service charge and tax", () => {
    const totals = calculateBill({
      lines,
      taxRateBps: 500,
      serviceChargeBps: 1_000,
      discount: { type: "percent", bps: 1_000 },
    });
    expect(totals.discount).toBe(6_200);
    expect(totals.serviceCharge).toBe(5_580);
    expect(totals.taxableAmount).toBe(61_380);
    expect(totals.tax).toBe(3_069);
    expect(totals.total).toBe(64_449);
  });

  it("applies a flat discount", () => {
    const totals = calculateBill({
      lines,
      taxRateBps: 0,
      discount: { type: "flat", amount: 2_000 },
    });
    expect(totals.total).toBe(60_000);
  });

  it("rounds fractional paise to the nearest paisa", () => {
    const totals = calculateBill({ lines: [{ unitPrice: 333, quantity: 1 }], taxRateBps: 500 });
    expect(totals.tax).toBe(17);
  });

  it("rejects a flat discount larger than the subtotal", () => {
    expect(() =>
      calculateBill({ lines, taxRateBps: 500, discount: { type: "flat", amount: 70_000 } }),
    ).toThrow("Discount cannot exceed the subtotal");
  });

  it("rejects invalid quantities, prices and rates", () => {
    expect(() =>
      calculateBill({ lines: [{ unitPrice: 100, quantity: 0 }], taxRateBps: 0 }),
    ).toThrow();
    expect(() =>
      calculateBill({ lines: [{ unitPrice: -1, quantity: 1 }], taxRateBps: 0 }),
    ).toThrow();
    expect(() =>
      calculateBill({ lines: [{ unitPrice: 10.5, quantity: 1 }], taxRateBps: 0 }),
    ).toThrow();
    expect(() => calculateBill({ lines, taxRateBps: 10_001 })).toThrow();
  });
});
