export type SalesCsvRow = {
  invoiceNumber: string;
  issuedAt: string;
  orderNumber: number | null;
  orderType: string;
  table: string | null;
  subtotal: number;
  discount: number;
  serviceCharge: number;
  tax: number;
  total: number;
  payments: { method: string; amount: number }[];
};

const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One CSV cell: text that a spreadsheet could run as a formula is prefixed with an apostrophe,
 * and cells with commas, quotes or line breaks are quoted with doubled quotes.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  let text = String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Paise as a plain rupee amount with two decimals ("1234.50"), safe for spreadsheets. */
export function rupees(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export const SALES_CSV_HEADER = [
  "Invoice number",
  "Issued at",
  "Order number",
  "Order type",
  "Table",
  "Subtotal (INR)",
  "Discount (INR)",
  "Service charge (INR)",
  "Tax (INR)",
  "Total (INR)",
  "Cash (INR)",
  "UPI (INR)",
  "Card (INR)",
  "Other (INR)",
];

export function salesCsv(rows: SalesCsvRow[], timeZone: string): string {
  const time = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const lines = [SALES_CSV_HEADER.map(csvCell).join(",")];
  for (const row of rows) {
    const paid = (method: string) =>
      row.payments.filter((p) => p.method === method).reduce((sum, p) => sum + p.amount, 0);
    lines.push(
      [
        csvCell(row.invoiceNumber),
        csvCell(time.format(new Date(row.issuedAt)).replace(",", "")),
        row.orderNumber === null ? "" : String(row.orderNumber),
        csvCell(row.orderType),
        csvCell(row.table),
        rupees(row.subtotal),
        rupees(row.discount),
        rupees(row.serviceCharge),
        rupees(row.tax),
        rupees(row.total),
        rupees(paid("cash")),
        rupees(paid("upi")),
        rupees(paid("card")),
        rupees(paid("other")),
      ].join(","),
    );
  }
  // Excel opens UTF-8 correctly only with a byte-order mark.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
