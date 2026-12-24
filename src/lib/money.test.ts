import { describe, expect, it } from "vitest";

import {
  calculateBill,
  cashChange,
  formatMoney,
  formatMoneyCompact,
  fromMinor,
  minorToInput,
  parseMajorToMinor,
  splitTax,
  toMinor,
} from "@/lib/money";

describe("parseMajorToMinor", () => {
  it.each([
    ["249", 24900],
    ["249.5", 24950],
    ["249.50", 24950],
    ["0.1", 10],
    ["0.29", 29],
    [" 45 ", 4500],
    ["1000000", 100000000],
  ])("parses %s to %d paise", (input, expected) => {
    expect(parseMajorToMinor(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "1.234", "1,000", "1e3", "12345678", ".5"])("rejects %s", (input) => {
    expect(parseMajorToMinor(input)).toBeNull();
  });

  it("round-trips through minorToInput", () => {
    for (const minor of [0, 10, 4500, 24950, 24900, 100000000]) {
      expect(parseMajorToMinor(minorToInput(minor))).toBe(minor);
    }
    expect(minorToInput(24950)).toBe("249.50");
    expect(minorToInput(24900)).toBe("249");
  });
});

describe("formatMoneyCompact", () => {
  it("uses Indian compact notation", () => {
    expect(formatMoneyCompact(12_000_000)).toBe("₹1.2L");
    // Node 22 ICU prints ₹45.0K; Node 24 prints ₹45K. Both are Indian compact notation.
    expect(formatMoneyCompact(4_500_000)).toMatch(/^₹45(\.0)?K$/);
  });
});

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

describe("billing rules", () => {
  it("documents the exact order: discount, then service charge, then tax, each rounded half-up", () => {
    // 2 × ₹120 + ₹60 = ₹300; 12.5% discount = ₹37.50; service 10% of ₹262.50 = ₹26.25;
    // GST 5% of ₹288.75 = ₹14.4375 → ₹14.44; total ₹303.19
    expect(
      calculateBill({
        lines: [
          { unitPrice: 12000, quantity: 2 },
          { unitPrice: 6000, quantity: 1 },
        ],
        taxRateBps: 500,
        serviceChargeBps: 1000,
        discount: { type: "percent", bps: 1250 },
      }),
    ).toEqual({
      subtotal: 30000,
      discount: 3750,
      serviceCharge: 2625,
      taxableAmount: 28875,
      tax: 1444,
      total: 30319,
    });
  });

  it("supports zero, maximum and flat discounts", () => {
    const lines = [{ unitPrice: 33333, quantity: 3 }];
    expect(calculateBill({ lines, taxRateBps: 500 }).total).toBe(104999);
    expect(
      calculateBill({ lines, taxRateBps: 500, discount: { type: "percent", bps: 0 } }).discount,
    ).toBe(0);
    expect(
      calculateBill({ lines, taxRateBps: 500, discount: { type: "percent", bps: 10_000 } }).total,
    ).toBe(0);
    expect(
      calculateBill({ lines, taxRateBps: 500, discount: { type: "flat", amount: 99999 } }).total,
    ).toBe(0);
    expect(() =>
      calculateBill({ lines, taxRateBps: 500, discount: { type: "percent", bps: 10_001 } }),
    ).toThrow();
    expect(() =>
      calculateBill({ lines, taxRateBps: 500, discount: { type: "flat", amount: -1 } }),
    ).toThrow();
  });

  it("splits tax into halves that reconcile exactly", () => {
    expect(splitTax(1444)).toEqual({ central: 722, state: 722 });
    expect(splitTax(1351)).toEqual({ central: 676, state: 675 });
    expect(splitTax(0)).toEqual({ central: 0, state: 0 });
    for (const tax of [1, 7, 99, 12345, 9_999_999]) {
      const { central, state } = splitTax(tax);
      expect(central + state).toBe(tax);
    }
    expect(() => splitTax(-1)).toThrow();
    expect(() => splitTax(1.5)).toThrow();
  });

  it("computes cash change and rejects insufficient cash", () => {
    expect(cashChange(28350, 30000)).toBe(1650);
    expect(cashChange(28350, 28350)).toBe(0);
    expect(cashChange(28350, 28349)).toBeNull();
    expect(cashChange(28350, 1.5)).toBeNull();
  });
});
