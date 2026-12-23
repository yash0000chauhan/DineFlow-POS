import { jsPDF } from "jspdf";

import { ORDER_TYPE_LABEL } from "@/features/orders/schemas";

import { discountLabel, formatRate, type InvoiceView, taxRows } from "./invoice-model";
import { PAYMENT_METHOD_LABEL } from "./schemas";

const PAGE_W = 210;
const PAGE_H = 297;
const M = 16;
const CONTENT_W = PAGE_W - 2 * M;
const BOTTOM = PAGE_H - 22;
const ORANGE: [number, number, number] = [234, 88, 12];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const ACCENT: [number, number, number] = [255, 247, 237];
const RULE: [number, number, number] = [226, 232, 240];

// Columns of the items table (x positions in mm; amounts are right-aligned at their x).
const COL = { index: M + 2, item: M + 10, qty: M + 118, unit: M + 148, amount: M + CONTENT_W - 2 };
const ITEM_W = COL.qty - 12 - COL.item;

/** The built-in PDF fonts only cover Latin-1; map common symbols and drop the rest. */
export function pdfText(value: string): string {
  return value
    .replace(/₹/g, "Rs.")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?");
}

export function formatAmount(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const rupees = Math.trunc(abs / 100).toLocaleString("en-IN");
  return `${sign}${rupees}.${String(abs % 100).padStart(2, "0")}`;
}

function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

/** Builds an A4 invoice from authoritative invoice data. */
export function buildInvoicePdf(invoice: InvoiceView, options: { compress?: boolean } = {}): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: options.compress ?? true });
  doc.setProperties({
    title: `Invoice ${invoice.invoiceNumber}`,
    subject: `${invoice.restaurant.name} invoice`,
    creator: "DineFlow POS",
  });
  let y = M;

  const setText = (size: number, style: "normal" | "bold" = "normal", color = INK) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const text = (
    value: string,
    x: number,
    yy: number,
    align: "left" | "right" | "center" = "left",
  ) => {
    doc.text(pdfText(value), x, yy, { align });
  };
  const wrap = (value: string, width: number): string[] =>
    doc.splitTextToSize(pdfText(value), width) as string[];
  const ensureSpace = (height: number, onNewPage?: () => void) => {
    if (y + height > BOTTOM) {
      doc.addPage();
      y = M;
      onNewPage?.();
    }
  };

  // Brand bar and header
  doc.setFillColor(...ORANGE);
  doc.rect(0, 0, PAGE_W, 3, "F");
  setText(8, "bold", ORANGE);
  text("DINEFLOW POS", M, y);
  y += 7;

  const rightX = M + CONTENT_W;
  setText(18, "bold");
  const nameLines = wrap(invoice.restaurant.name, 100);
  doc.text(nameLines, M, y);
  setText(16, "bold", ORANGE);
  text(invoice.status === "void" ? "INVOICE (VOID)" : "INVOICE", rightX, y, "right");
  let leftY = y + nameLines.length * 7 - 2;
  setText(9, "normal", MUTED);
  const details = [
    invoice.restaurant.legalName,
    invoice.restaurant.address,
    [invoice.restaurant.phone, invoice.restaurant.email].filter(Boolean).join("  ·  ") || null,
    invoice.restaurant.gstin ? `GSTIN: ${invoice.restaurant.gstin}` : null,
  ].filter((v): v is string => Boolean(v));
  for (const line of details) {
    const wrapped = wrap(line, 105);
    doc.text(wrapped, M, leftY);
    leftY += wrapped.length * 4.4;
  }

  const meta: [string, string][] = [
    ["Invoice no.", invoice.invoiceNumber],
    ["Date", formatDate(invoice.issuedAt, invoice.restaurant.timeZone)],
    ["Order no.", `#${invoice.order.number}`],
    [
      "Order type",
      ORDER_TYPE_LABEL[invoice.order.type] +
        (invoice.order.table ? ` · Table ${invoice.order.table}` : ""),
    ],
  ];
  let rightY = y + 7;
  for (const [label, value] of meta) {
    setText(9, "normal", MUTED);
    text(label, rightX - 48, rightY);
    setText(9, "bold");
    text(value, rightX, rightY, "right");
    rightY += 5;
  }
  y = Math.max(leftY, rightY) + 3;

  // People
  const people: [string, string][] = [];
  const customer = [invoice.order.customerName, invoice.order.customerPhone]
    .filter(Boolean)
    .join(" · ");
  if (customer) people.push(["Customer", customer]);
  if (invoice.order.deliveryAddress) people.push(["Deliver to", invoice.order.deliveryAddress]);
  if (invoice.order.guests) people.push(["Guests", String(invoice.order.guests)]);
  if (invoice.order.staff) people.push(["Order taken by", invoice.order.staff]);
  if (invoice.cashier) people.push(["Cashier", invoice.cashier]);
  if (people.length) {
    doc.setDrawColor(...RULE);
    doc.line(M, y, rightX, y);
    y += 6;
    for (const [label, value] of people) {
      const wrapped = wrap(value, CONTENT_W - 40);
      ensureSpace(wrapped.length * 4.6 + 1);
      setText(9, "normal", MUTED);
      text(label, M, y);
      setText(9, "normal");
      doc.text(wrapped, M + 36, y);
      y += wrapped.length * 4.6 + 0.6;
    }
    y += 2;
  }

  // Items table
  const header = () => {
    doc.setFillColor(...ACCENT);
    doc.rect(M, y, CONTENT_W, 8, "F");
    setText(8.5, "bold", MUTED);
    text("#", COL.index, y + 5.3);
    text("ITEM", COL.item, y + 5.3);
    text("QTY", COL.qty, y + 5.3, "right");
    text("UNIT PRICE", COL.unit, y + 5.3, "right");
    text("AMOUNT (INR)", COL.amount, y + 5.3, "right");
    y += 11;
  };
  ensureSpace(20);
  header();
  invoice.lines.forEach((line, index) => {
    setText(9.5);
    const nameLines = wrap(line.name, ITEM_W);
    const noteLines = line.notes ? wrap(`Note: ${line.notes}`, ITEM_W) : [];
    const height = nameLines.length * 4.6 + noteLines.length * 4 + 2.4;
    ensureSpace(height, header);
    setText(9.5, "normal", MUTED);
    text(String(index + 1), COL.index, y);
    setText(9.5);
    doc.text(nameLines, COL.item, y);
    text(String(line.quantity), COL.qty, y, "right");
    text(formatAmount(line.unitPrice), COL.unit, y, "right");
    text(formatAmount(line.lineTotal), COL.amount, y, "right");
    if (noteLines.length) {
      setText(8, "normal", MUTED);
      doc.text(noteLines, COL.item, y + nameLines.length * 4.6 - 0.6);
    }
    y += height;
    doc.setDrawColor(...RULE);
    doc.line(M, y - 2.6, rightX, y - 2.6);
  });

  // Totals
  const totals: [string, string, boolean][] = [["Subtotal", formatAmount(invoice.subtotal), false]];
  if (invoice.discount > 0) {
    totals.push([
      discountLabel(invoice.discountDetail),
      `-${formatAmount(invoice.discount)}`,
      false,
    ]);
  }
  if (invoice.serviceCharge > 0 || invoice.serviceChargeBps > 0) {
    totals.push([
      `Service charge (${formatRate(invoice.serviceChargeBps)})`,
      formatAmount(invoice.serviceCharge),
      false,
    ]);
  }
  for (const row of taxRows(invoice.tax, invoice.taxRateBps, invoice.restaurant.gstin)) {
    totals.push([row.label, formatAmount(row.amount), false]);
  }
  const labelX = M + CONTENT_W - 80;
  ensureSpace(totals.length * 5.5 + 16);
  y += 2;
  for (const [label, value] of totals) {
    setText(9.5, "normal", MUTED);
    text(label, labelX, y);
    setText(9.5);
    text(value, COL.amount, y, "right");
    y += 5.5;
  }
  doc.setFillColor(...ACCENT);
  doc.rect(labelX - 3, y - 2, rightX - labelX + 3, 10, "F");
  setText(12, "bold");
  text("Total", labelX, y + 5);
  text(`INR ${formatAmount(invoice.total)}`, COL.amount, y + 5, "right");
  y += 14;
  if (invoice.discountDetail?.reason) {
    setText(8.5, "normal", MUTED);
    const reason = wrap(`Discount reason: ${invoice.discountDetail.reason}`, rightX - labelX);
    ensureSpace(reason.length * 4);
    doc.text(reason, labelX, y);
    y += reason.length * 4 + 2;
  }

  // Payments
  ensureSpace(12 + invoice.payments.length * 5);
  setText(10, "bold");
  text("Payment", M, y);
  setText(9, "bold", invoice.status === "void" ? MUTED : [22, 163, 74]);
  const status =
    invoice.status === "void"
      ? "VOID"
      : invoice.paid >= invoice.total
        ? invoice.total === 0
          ? "NO PAYMENT DUE"
          : "PAID"
        : "UNPAID";
  text(status, rightX, y, "right");
  y += 6;
  for (const p of invoice.payments) {
    ensureSpace(5);
    setText(9.5);
    const ref = p.reference ? ` (Ref: ${p.reference})` : "";
    text(`${PAYMENT_METHOD_LABEL[p.method]}${ref}`, M, y);
    text(formatAmount(p.amount), COL.amount, y, "right");
    y += 5;
    if (p.method === "cash" && p.tendered !== null && p.tendered > p.amount) {
      setText(8.5, "normal", MUTED);
      text(
        `Cash received ${formatAmount(p.tendered)} · Change returned ${formatAmount(p.tendered - p.amount)}`,
        M + 4,
        y,
      );
      y += 5;
    }
  }
  setText(8, "normal", MUTED);
  ensureSpace(6);
  text(
    "Payment recorded by the restaurant. No online payment was processed by DineFlow.",
    M,
    y + 1,
  );
  y += 6;
  if (invoice.status === "void" && invoice.voidReason) {
    ensureSpace(6);
    setText(9, "bold", [220, 38, 38]);
    text(`Voided: ${invoice.voidReason}`, M, y + 1);
    y += 6;
  }

  if (invoice.restaurant.footer) {
    const footer = wrap(invoice.restaurant.footer, CONTENT_W - 20);
    ensureSpace(footer.length * 4.6 + 6);
    y += 4;
    setText(9.5, "normal");
    doc.text(footer, PAGE_W / 2, y, { align: "center" });
  }

  // Page footer on every page
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...RULE);
    doc.line(M, PAGE_H - 14, rightX, PAGE_H - 14);
    setText(8, "normal", MUTED);
    text(`${invoice.invoiceNumber} · ${invoice.restaurant.name}`, M, PAGE_H - 9);
    text(`Page ${page} of ${pages}`, rightX, PAGE_H - 9, "right");
  }
  return doc;
}

export function invoicePdfFileName(invoice: InvoiceView): string {
  return `${invoice.invoiceNumber.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
}
