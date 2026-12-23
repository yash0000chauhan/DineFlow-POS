import type { OrderType } from "@/features/orders/schemas";
import { splitTax } from "@/lib/money";

import type { PaymentMethod } from "./schemas";

export type InvoiceLine = {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  notes: string | null;
};

export type InvoicePayment = {
  method: PaymentMethod | "other";
  amount: number;
  tendered: number | null;
  reference: string | null;
};

export type InvoiceDiscount =
  | { type: "percent"; bps: number; reason: string | null }
  | { type: "flat"; amount: number; reason: string | null };

export type InvoiceView = {
  id: string;
  invoiceNumber: string;
  status: "issued" | "void";
  issuedAt: string;
  voidReason: string | null;
  restaurant: {
    name: string;
    legalName: string | null;
    gstin: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    footer: string | null;
    currency: string;
    timeZone: string;
  };
  order: {
    id: string;
    number: number;
    type: OrderType;
    table: string | null;
    guests: number | null;
    customerName: string | null;
    customerPhone: string | null;
    deliveryAddress: string | null;
    staff: string | null;
  };
  cashier: string | null;
  lines: InvoiceLine[];
  discountDetail: InvoiceDiscount | null;
  subtotal: number;
  discount: number;
  serviceCharge: number;
  tax: number;
  total: number;
  taxRateBps: number;
  serviceChargeBps: number;
  payments: InvoicePayment[];
  paid: number;
  change: number;
};

export type InvoiceRow = {
  id: string;
  order_id: string;
  invoice_number: string;
  status: "issued" | "void";
  issued_at: string;
  void_reason: string | null;
  subtotal: number;
  discount: number;
  service_charge: number;
  tax: number;
  total: number;
  tax_rate_bps: number;
  service_charge_bps: number;
  snapshot: unknown;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const int = (v: unknown): number | null => (Number.isSafeInteger(v) ? (v as number) : null);

/**
 * Builds the printable invoice from the immutable invoice row and its snapshot. Amounts always come
 * from the row; descriptive data (names, address, lines) comes from the snapshot taken at billing
 * time, so later menu, price or restaurant changes never alter an issued invoice. `defaults` only
 * fills formatting data (currency, time zone) and the cashier name for invoices issued before
 * those were captured.
 */
export function buildInvoiceView(
  row: InvoiceRow,
  payments: InvoicePayment[],
  defaults: { currency: string; timeZone: string; cashier: string | null },
): InvoiceView {
  const snap = obj(row.snapshot);
  const rest = obj(snap.restaurant);
  const order = obj(snap.order);
  const discount = obj(snap.discount);

  const lines: InvoiceLine[] = (Array.isArray(snap.lines) ? snap.lines : []).map((raw) => {
    const l = obj(raw);
    const quantity = int(l.quantity) ?? 0;
    const unitPrice = int(l.unit_price) ?? 0;
    return {
      name: str(l.name) ?? "Item",
      quantity,
      unitPrice,
      lineTotal: int(l.line_total) ?? quantity * unitPrice,
      notes: str(l.notes),
    };
  });

  let discountDetail: InvoiceDiscount | null = null;
  if (discount.type === "percent" && int(discount.bps) !== null) {
    discountDetail = { type: "percent", bps: int(discount.bps)!, reason: str(discount.reason) };
  } else if (discount.type === "flat" && int(discount.amount) !== null) {
    discountDetail = { type: "flat", amount: int(discount.amount)!, reason: str(discount.reason) };
  }

  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const change = payments.reduce(
    (sum, p) => sum + (p.method === "cash" && p.tendered !== null ? p.tendered - p.amount : 0),
    0,
  );

  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    status: row.status,
    issuedAt: row.issued_at,
    voidReason: row.void_reason,
    restaurant: {
      name: str(rest.name) ?? "Restaurant",
      legalName: str(rest.legal_name),
      gstin: str(rest.gstin),
      address: str(rest.address),
      phone: str(rest.phone),
      email: str(rest.email),
      footer: str(rest.receipt_footer),
      currency: str(rest.currency) ?? defaults.currency,
      timeZone: str(rest.timezone) ?? defaults.timeZone,
    },
    order: {
      id: row.order_id,
      number: int(order.number) ?? 0,
      type: (["dine_in", "takeaway", "delivery"].includes(order.type as string)
        ? order.type
        : "dine_in") as OrderType,
      table: str(order.table),
      guests: int(order.guests),
      customerName: str(order.customer_name),
      customerPhone: str(order.customer_phone),
      deliveryAddress: str(order.delivery_address),
      staff: str(order.staff),
    },
    cashier: str(snap.cashier) ?? defaults.cashier,
    lines,
    discountDetail,
    subtotal: row.subtotal,
    discount: row.discount,
    serviceCharge: row.service_charge,
    tax: row.tax,
    total: row.total,
    taxRateBps: row.tax_rate_bps,
    serviceChargeBps: row.service_charge_bps,
    payments,
    paid,
    change,
  };
}

export function formatRate(bps: number): string {
  return `${Number((bps / 100).toFixed(3))}%`;
}

/**
 * Tax rows to print. With a GSTIN on file the tax is shown as CGST + SGST halves that add up
 * exactly; without one it is a single "Tax" row, so no registration is implied.
 */
export function taxRows(
  tax: number,
  rateBps: number,
  gstin: string | null,
): { label: string; amount: number }[] {
  if (rateBps === 0 && tax === 0) return [];
  if (!gstin) return [{ label: `Tax (${formatRate(rateBps)})`, amount: tax }];
  const { central, state } = splitTax(tax);
  return [
    { label: `CGST (${formatRate(rateBps / 2)})`, amount: central },
    { label: `SGST (${formatRate(rateBps / 2)})`, amount: state },
  ];
}

export function discountLabel(d: InvoiceDiscount | null): string {
  if (!d) return "Discount";
  return d.type === "percent" ? `Discount (${formatRate(d.bps)})` : "Discount";
}
