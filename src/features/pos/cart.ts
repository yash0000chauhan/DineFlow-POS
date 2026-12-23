import { calculateBill } from "@/lib/money";

import { MAX_QUANTITY, type OrderType } from "../orders/schemas";

export type CartLine = {
  key: string;
  menuItemId: string;
  name: string;
  /** Display price only; the server re-prices every line from the database. */
  unitPrice: number;
  quantity: number;
  notes: string;
  imageUrl: string | null;
  isVeg: boolean;
};

export type Draft = {
  ownerKey: string;
  orderId: string | null;
  orderNumber: number | null;
  requestId: string;
  type: OrderType;
  tableId: string | null;
  guests: number | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string;
  lines: CartLine[];
};

export type CartMenuItem = Pick<
  CartLine,
  "menuItemId" | "name" | "unitPrice" | "imageUrl" | "isVeg"
>;

export function emptyDraft(ownerKey: string, preset: Partial<Draft> = {}): Draft {
  return {
    ownerKey,
    orderId: null,
    orderNumber: null,
    requestId: crypto.randomUUID(),
    type: "dine_in",
    tableId: null,
    guests: null,
    customerName: "",
    customerPhone: "",
    deliveryAddress: "",
    notes: "",
    lines: [],
    ...preset,
  };
}

export function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(quantity)));
}

/** Adds one of an item, merging into an existing line for the same item without notes. */
export function addItem(
  lines: CartLine[],
  item: CartMenuItem,
  makeKey: () => string = () => crypto.randomUUID(),
): CartLine[] {
  const index = lines.findIndex((l) => l.menuItemId === item.menuItemId && l.notes === "");
  if (index >= 0) {
    return lines.map((l, i) =>
      i === index ? { ...l, quantity: clampQuantity(l.quantity + 1) } : l,
    );
  }
  return [...lines, { ...item, key: makeKey(), quantity: 1, notes: "" }];
}

export function changeQuantity(lines: CartLine[], key: string, delta: number): CartLine[] {
  return lines.map((l) =>
    l.key === key ? { ...l, quantity: clampQuantity(l.quantity + delta) } : l,
  );
}

export function removeLine(lines: CartLine[], key: string): CartLine[] {
  return lines.filter((l) => l.key !== key);
}

export function setLineNotes(lines: CartLine[], key: string, notes: string): CartLine[] {
  return lines.map((l) => (l.key === key ? { ...l, notes: notes.slice(0, 200) } : l));
}

export function itemCount(lines: { quantity: number }[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

/**
 * Estimated bill for display, using the same integer-paise rules as billing. Sent lines are
 * included so an existing order shows its full value.
 */
export function estimateTotals(
  lines: { unitPrice: number; quantity: number }[],
  rates: { taxRateBps: number; serviceChargeBps: number },
) {
  return calculateBill({
    lines: lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
    taxRateBps: rates.taxRateBps,
    serviceChargeBps: rates.serviceChargeBps,
  });
}
