import { describe, expect, it } from "vitest";

import {
  buildPayments,
  cashSuggestions,
  computeCheckout,
  parseDiscount,
  type PaymentRow,
} from "./checkout";
import { buildInvoiceView, type InvoiceRow, taxRows } from "./invoice-model";
import { buildInvoicePdf, formatAmount, pdfText } from "./invoice-pdf";
import { looksLikeCardNumber, settleSchema } from "./schemas";

const ORDER = "8f2b1c9e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";
const REQUEST = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

function row(overrides: Partial<InvoiceRow> = {}): InvoiceRow {
  return {
    id: "invoice-1",
    order_id: ORDER,
    invoice_number: "INV-000042",
    status: "issued",
    issued_at: "2026-12-24T10:30:00Z",
    void_reason: null,
    subtotal: 30000,
    discount: 3000,
    service_charge: 0,
    tax: 1350,
    total: 28350,
    tax_rate_bps: 500,
    service_charge_bps: 0,
    snapshot: {
      restaurant: {
        name: "Café Tester",
        gstin: "29AABCS1234F1Z5",
        address: "1 MG Road",
        phone: "+91 80 1234",
        receipt_footer: "Thank you!",
        timezone: "Asia/Kolkata",
        currency: "INR",
      },
      order: { number: 512, type: "dine_in", table: "T4", guests: 2, staff: "Asha" },
      cashier: "Ravi",
      lines: [
        {
          name: "Masala Dosa",
          unit_price: 12000,
          quantity: 2,
          line_total: 24000,
          notes: "Less oil",
        },
        { name: "Filter Coffee", unit_price: 6000, quantity: 1, line_total: 6000 },
      ],
      discount: { type: "percent", bps: 1000, reason: "Regular guest" },
      tax_rate_bps: 500,
    },
    ...overrides,
  };
}

const DEFAULTS = { currency: "INR", timeZone: "Asia/Kolkata", cashier: "Fallback" };

describe("invoice model", () => {
  it("takes amounts from the invoice row and descriptions from the snapshot", () => {
    const view = buildInvoiceView(
      row(),
      [{ method: "cash", amount: 28350, tendered: 30000, reference: null }],
      DEFAULTS,
    );
    expect(view).toMatchObject({
      invoiceNumber: "INV-000042",
      total: 28350,
      cashier: "Ravi",
      paid: 28350,
      change: 1650,
      discountDetail: { type: "percent", bps: 1000, reason: "Regular guest" },
      order: { number: 512, table: "T4", type: "dine_in" },
    });
    expect(view.lines.map((l) => l.lineTotal)).toEqual([24000, 6000]);
  });

  it("reads older snapshots without cashier, footer or currency", () => {
    const view = buildInvoiceView(
      row({
        snapshot: {
          restaurant: { name: "Old" },
          order: { number: 1, type: "takeaway" },
          lines: [],
        },
      }),
      [],
      DEFAULTS,
    );
    expect(view.cashier).toBe("Fallback");
    expect(view.restaurant).toMatchObject({ name: "Old", footer: null, currency: "INR" });
    expect(view.discountDetail).toBeNull();
  });

  it("shows CGST and SGST only with a GSTIN, and they reconcile", () => {
    expect(taxRows(1351, 500, null)).toEqual([{ label: "Tax (5%)", amount: 1351 }]);
    const split = taxRows(1351, 500, "29AABCS1234F1Z5");
    expect(split).toEqual([
      { label: "CGST (2.5%)", amount: 676 },
      { label: "SGST (2.5%)", amount: 675 },
    ]);
    expect(split.reduce((s, r) => s + r.amount, 0)).toBe(1351);
    expect(taxRows(0, 0, null)).toEqual([]);
  });
});

describe("invoice PDF", () => {
  it("formats amounts and text for the built-in font", () => {
    expect(formatAmount(28350)).toBe("283.50");
    expect(formatAmount(12345678)).toBe("1,23,456.78");
    expect(formatAmount(5)).toBe("0.05");
    expect(pdfText("Café ₹100 – “ok”")).toBe('Cafe Rs.100 - "ok"');
    expect(pdfText("पनीर")).toBe("????");
  });

  it("includes every line across pages with long names, discount and split payments", () => {
    const lines = Array.from({ length: 70 }, (_, i) => ({
      name: `Item ${i + 1} ${i % 7 === 0 ? "with an exceptionally long descriptive name that must wrap onto several lines without overlapping" : "Paneer"}`,
      unit_price: 10000 + i,
      quantity: 1 + (i % 3),
      line_total: (10000 + i) * (1 + (i % 3)),
      notes: i % 10 === 0 ? "No onion, extra spicy" : null,
    }));
    const subtotal = lines.reduce((s, l) => s + l.line_total, 0);
    const view = buildInvoiceView(
      row({
        subtotal,
        discount: 5000,
        tax: Math.round(((subtotal - 5000) * 500) / 10000),
        total: subtotal - 5000 + Math.round(((subtotal - 5000) * 500) / 10000),
        snapshot: {
          ...(row().snapshot as object),
          lines,
          discount: { type: "flat", amount: 5000 },
        },
      }),
      [
        { method: "cash", amount: 100000, tendered: 100000, reference: null },
        { method: "upi", amount: 50000, reference: "UTR123", tendered: null },
      ],
      DEFAULTS,
    );
    const doc = buildInvoicePdf(view, { compress: false });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const raw = doc.output();
    for (let i = 1; i <= 70; i++) expect(raw).toContain(`(Item ${i} `);
    expect(raw).toContain(`(INR ${formatAmount(view.total)})`);
    expect(raw).toContain("(CGST \\(2.5%\\))");
    expect(raw).toContain("(UPI \\(Ref: UTR123\\))");
    expect(raw).toContain(`(Page ${doc.getNumberOfPages()} of ${doc.getNumberOfPages()})`);
  });

  it("builds a one-item invoice on a single page", () => {
    const view = buildInvoiceView(
      row({
        subtotal: 6000,
        discount: 0,
        tax: 300,
        total: 6300,
        snapshot: {
          ...(row().snapshot as object),
          lines: [{ name: "Tea", unit_price: 6000, quantity: 1, line_total: 6000 }],
          discount: null,
        },
      }),
      [{ method: "card", amount: 6300, tendered: null, reference: "APPR 1234" }],
      DEFAULTS,
    );
    const doc = buildInvoicePdf(view, { compress: false });
    expect(doc.getNumberOfPages()).toBe(1);
    expect(doc.output()).toContain("(INR 63.00)");
  });
});

describe("settle schema", () => {
  const base = {
    orderId: ORDER,
    requestId: REQUEST,
    discount: null,
    payments: [{ method: "cash", amount: 28350, tendered: 30000 }],
  };

  it("accepts single, split and no-payment settlements", () => {
    expect(settleSchema.safeParse(base).success).toBe(true);
    expect(
      settleSchema.safeParse({
        ...base,
        payments: [
          { method: "upi", amount: 20000, reference: "UTR 1234" },
          { method: "card", amount: 8350 },
        ],
      }).success,
    ).toBe(true);
    expect(
      settleSchema.safeParse({
        ...base,
        discount: { type: "percent", bps: 10000 },
        discountReason: "Staff meal",
        payments: [],
      }).success,
    ).toBe(true);
  });

  it("rejects unsafe or invalid input with field errors", () => {
    const issues = (input: object) =>
      settleSchema.safeParse({ ...base, ...input }).error?.issues.map((i) => i.path.join(".")) ??
      [];
    expect(issues({ discount: { type: "flat", amount: 500 } })).toContain("discountReason");
    expect(issues({ discount: { type: "percent", bps: 10001 }, discountReason: "x" })).toContain(
      "discount.bps",
    );
    expect(issues({ payments: [{ method: "cash", amount: 28350, tendered: 100 }] })).toContain(
      "payments.0.tendered",
    );
    expect(
      issues({ payments: [{ method: "card", amount: 28350, reference: "4111 1111 1111 1111" }] }),
    ).toContain("payments.0.reference");
    expect(issues({ payments: [{ method: "upi", amount: 0 }] })).toContain("payments.0.amount");
    expect(issues({ payments: [{ method: "upi", amount: 10.5 }] })).toContain("payments.0.amount");
    expect(issues({ payments: [{ method: "other", amount: 100 }] })).toContain("payments.0.method");
    expect(
      issues({
        payments: [
          { method: "upi", amount: 100 },
          { method: "upi", amount: 100 },
        ],
      }),
    ).toContain("payments");
    expect(issues({ orderId: "1; drop table" })).toContain("orderId");
  });

  it("detects card numbers in references", () => {
    expect(looksLikeCardNumber("4111-1111-1111-1111")).toBe(true);
    expect(looksLikeCardNumber("UTR123456789012")).toBe(false);
    expect(looksLikeCardNumber("APPR 4821")).toBe(false);
  });
});

describe("checkout logic", () => {
  const lines = [
    { unitPrice: 12000, quantity: 2 },
    { unitPrice: 6000, quantity: 1 },
  ];
  const rates = { taxRateBps: 500, serviceChargeBps: 0 };
  const row = (patch: Partial<PaymentRow>): PaymentRow => ({
    key: "r",
    method: "cash",
    amount: "",
    received: "",
    reference: "",
    ...patch,
  });

  it("parses percent and rupee discounts and matches the server totals", () => {
    expect(parseDiscount("percent", "12.5")).toEqual({ discount: { type: "percent", bps: 1250 } });
    expect(parseDiscount("flat", "49.50")).toEqual({ discount: { type: "flat", amount: 4950 } });
    expect(parseDiscount("percent", "101").error).toMatch(/100%/);
    expect(parseDiscount("percent", "abc").error).toBeTruthy();
    expect(parseDiscount("none", "50")).toEqual({ discount: null });
    expect(computeCheckout(lines, rates, "percent", "10").totals.total).toBe(28350);
    const tooMuch = computeCheckout(lines, rates, "flat", "301");
    expect(tooMuch.discountError).toMatch(/subtotal/);
    expect(tooMuch.totals.total).toBe(31500);
  });

  it("builds single and split payments and reports mistakes per field", () => {
    expect(buildPayments([row({ received: "500" })], 28350, false)).toEqual({
      payments: [{ method: "cash", amount: 28350, tendered: 50000 }],
      errors: {},
      remaining: 0,
    });
    expect(buildPayments([row({ received: "200" })], 28350, false).errors).toEqual({
      "payments.0.tendered": "Cash received is less than the amount",
    });
    expect(
      buildPayments([row({ method: "card", reference: "4111 1111 1111 1111" })], 28350, false)
        .errors["payments.0.reference"],
    ).toMatch(/card numbers/);

    const split = buildPayments(
      [row({ amount: "100" }), row({ method: "upi", amount: "183.50", reference: "UTR9" })],
      28350,
      true,
    );
    expect(split.errors).toEqual({});
    expect(split.payments).toEqual([
      { method: "cash", amount: 10000 },
      { method: "upi", amount: 18350, reference: "UTR9" },
    ]);
    const short = buildPayments(
      [row({ amount: "100" }), row({ method: "upi", amount: "100" })],
      28350,
      true,
    );
    expect(short.remaining).toBe(8350);
    expect(short.errors.payments).toMatch(/add up/);
    expect(buildPayments([row({}), row({})], 28350, true).errors.payments).toMatch(/only once/);
    expect(buildPayments([row({})], 0, false)).toEqual({ payments: [], errors: {}, remaining: 0 });
  });

  it("suggests exact and rounded cash amounts", () => {
    expect(cashSuggestions(28350)).toEqual([28350, 30000, 50000, 200000]);
    expect(cashSuggestions(50000)).toEqual([50000, 200000]);
    expect(cashSuggestions(0)).toEqual([]);
  });
});
