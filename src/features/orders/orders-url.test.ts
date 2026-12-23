import { describe, expect, it } from "vitest";

import { ordersHref } from "./orders-url";
import { ordersFilterSchema, saveOrderSchema } from "./schemas";

const base = ordersFilterSchema.parse({});

describe("ordersHref", () => {
  it("omits defaults and resets the page when filters change", () => {
    expect(ordersHref(base)).toBe("/orders");
    expect(ordersHref({ ...base, page: 3 }, { status: "paid" })).toBe("/orders?status=paid");
    expect(ordersHref({ ...base, q: "42", range: "7d" }, { page: 2 })).toBe(
      "/orders?q=42&range=7d&page=2",
    );
  });
});

describe("ordersFilterSchema", () => {
  it("falls back to safe defaults", () => {
    expect(ordersFilterSchema.parse({ status: "x", type: "y", range: "z", page: "-1" })).toEqual({
      q: "",
      status: "all",
      type: "all",
      range: "today",
      page: 1,
    });
  });
});

describe("saveOrderSchema", () => {
  const id = "5b2c2b6e-6f1a-4c43-9d1d-1f2f3e4d5c6b";
  const base = {
    orderId: null,
    requestId: id,
    type: "takeaway" as const,
    tableId: null,
    guests: null,
    customerName: "",
    customerPhone: "",
    deliveryAddress: "",
    notes: "",
    lines: [{ menuItemId: id, quantity: 1, notes: "" }],
    action: "send" as const,
  };

  it("accepts a takeaway order without customer details", () => {
    expect(saveOrderSchema.safeParse(base).success).toBe(true);
  });

  it("carries no prices, so client prices cannot reach the server", () => {
    const parsed = saveOrderSchema.parse({ ...base, lines: [{ ...base.lines[0], unitPrice: 1 }] });
    expect(parsed.lines[0]).not.toHaveProperty("unitPrice");
  });

  it.each([
    ["dine-in without a table", { type: "dine_in" }, "tableId"],
    [
      "delivery without address",
      { type: "delivery", customerName: "A", customerPhone: "9000000000" },
      "deliveryAddress",
    ],
    ["new order without lines", { lines: [] }, "lines"],
    ["zero quantity", { lines: [{ menuItemId: id, quantity: 0, notes: "" }] }, "lines"],
    ["fractional quantity", { lines: [{ menuItemId: id, quantity: 1.5, notes: "" }] }, "lines"],
    ["quantity over 99", { lines: [{ menuItemId: id, quantity: 100, notes: "" }] }, "lines"],
    ["bad phone", { customerPhone: "call me" }, "customerPhone"],
    ["takeaway with a table", { tableId: id }, "tableId"],
  ])("rejects %s", (_label, patch, field) => {
    const result = saveOrderSchema.safeParse({ ...base, ...patch });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map((i) => i.path[0])).toContain(field);
  });

  it("allows editing an existing order down to no new lines", () => {
    expect(
      saveOrderSchema.safeParse({ ...base, orderId: id, lines: [], action: "save" }).success,
    ).toBe(true);
  });
});
