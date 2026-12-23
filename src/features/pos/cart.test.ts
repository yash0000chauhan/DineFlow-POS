import { describe, expect, it } from "vitest";

import {
  addItem,
  changeQuantity,
  clampQuantity,
  emptyDraft,
  estimateTotals,
  itemCount,
  removeLine,
  setLineNotes,
} from "./cart";

const dosa = {
  menuItemId: "dosa",
  name: "Masala Dosa",
  unitPrice: 12000,
  imageUrl: null,
  isVeg: true,
};
const coffee = {
  menuItemId: "coffee",
  name: "Filter Coffee",
  unitPrice: 6000,
  imageUrl: null,
  isVeg: true,
};
let n = 0;
const key = () => `k${++n}`;

describe("cart lines", () => {
  it("adds items and merges repeats of the same item", () => {
    let lines = addItem([], dosa, key);
    lines = addItem(lines, dosa, key);
    lines = addItem(lines, coffee, key);
    expect(lines.map((l) => [l.menuItemId, l.quantity])).toEqual([
      ["dosa", 2],
      ["coffee", 1],
    ]);
    expect(itemCount(lines)).toBe(3);
  });

  it("keeps a line with notes separate from a plain line", () => {
    let lines = addItem([], dosa, key);
    lines = setLineNotes(lines, lines[0]!.key, "No onion");
    lines = addItem(lines, dosa, key);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.notes).toBe("No onion");
    expect(lines[1]!.notes).toBe("");
  });

  it("increases, decreases and never goes below 1 or above 99", () => {
    let lines = addItem([], dosa, key);
    const k = lines[0]!.key;
    lines = changeQuantity(lines, k, -1);
    expect(lines[0]!.quantity).toBe(1);
    lines = changeQuantity(lines, k, 200);
    expect(lines[0]!.quantity).toBe(99);
    lines = changeQuantity(lines, k, -10);
    expect(lines[0]!.quantity).toBe(89);
  });

  it("removes lines and caps notes at 200 characters", () => {
    let lines = addItem(addItem([], dosa, key), coffee, key);
    lines = removeLine(lines, lines[0]!.key);
    expect(lines.map((l) => l.menuItemId)).toEqual(["coffee"]);
    lines = setLineNotes(lines, lines[0]!.key, "x".repeat(300));
    expect(lines[0]!.notes).toHaveLength(200);
  });

  it("clamps invalid quantities", () => {
    expect(clampQuantity(Number.NaN)).toBe(1);
    expect(clampQuantity(2.7)).toBe(2);
    expect(clampQuantity(-4)).toBe(1);
  });
});

describe("estimateTotals", () => {
  it("applies service charge and GST in integer paise", () => {
    const totals = estimateTotals(
      [
        { unitPrice: 12000, quantity: 2 },
        { unitPrice: 6000, quantity: 1 },
      ],
      { taxRateBps: 500, serviceChargeBps: 1000 },
    );
    expect(totals).toMatchObject({ subtotal: 30000, serviceCharge: 3000, tax: 1650, total: 34650 });
  });
});

describe("emptyDraft", () => {
  it("starts a dine-in draft with a fresh request id", () => {
    const a = emptyDraft("u:r");
    const b = emptyDraft("u:r", { type: "takeaway" });
    expect(a.type).toBe("dine_in");
    expect(b.type).toBe("takeaway");
    expect(a.requestId).not.toBe(b.requestId);
    expect(a.lines).toEqual([]);
  });
});
