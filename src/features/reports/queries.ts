import "server-only";

import type { OrderType } from "@/features/orders/schemas";
import { createClient } from "@/lib/supabase/server";

import type { SalesCsvRow } from "./csv";
import { type SalesReport, salesReportSchema } from "./report-schema";
import { REPORT_PAGE_SIZE } from "./schemas";

export async function getSalesReport(
  restaurantId: string,
  from: string,
  to: string,
): Promise<SalesReport> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sales_report", {
    p_restaurant_id: restaurantId,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Could not load the sales report: ${error.message}`);
  return salesReportSchema.parse(data);
}

type InvoiceRow = {
  id: string;
  invoice_number: string;
  issued_at: string;
  subtotal: number;
  discount: number;
  service_charge: number;
  tax: number;
  total: number;
  orders: { order_number: number; type: OrderType; dining_tables: { label: string } | null } | null;
  payments: { method: string; amount: number }[];
};

const SELECT =
  "id, invoice_number, issued_at, subtotal, discount, service_charge, tax, total, orders(order_number, type, dining_tables(label)), payments(method, amount)";

function toRow(r: InvoiceRow): SalesCsvRow & { id: string } {
  return {
    id: r.id,
    invoiceNumber: r.invoice_number,
    issuedAt: r.issued_at,
    orderNumber: r.orders?.order_number ?? null,
    orderType: r.orders?.type ?? "",
    table: r.orders?.dining_tables?.label ?? null,
    subtotal: r.subtotal,
    discount: r.discount,
    serviceCharge: r.service_charge,
    tax: r.tax,
    total: r.total,
    payments: r.payments,
  };
}

/** One page of issued invoices in [start, end), newest first. */
export async function listReportInvoices(
  restaurantId: string,
  start: string,
  end: string,
  page: number,
) {
  const supabase = await createClient();
  const from = (page - 1) * REPORT_PAGE_SIZE;
  const { data, error, count } = await supabase
    .from("invoices")
    .select(SELECT, { count: "exact" })
    .eq("restaurant_id", restaurantId)
    .eq("status", "issued")
    .gte("issued_at", start)
    .lt("issued_at", end)
    .order("issued_at", { ascending: false })
    .order("sequence", { ascending: false })
    .range(from, from + REPORT_PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load transactions: ${error.message}`);
  return { rows: (data as unknown as InvoiceRow[]).map(toRow), total: count ?? 0 };
}

/** Every issued invoice in [start, end), oldest first, fetched in pages (API limit is 1000 rows). */
export async function allReportInvoices(
  restaurantId: string,
  start: string,
  end: string,
): Promise<SalesCsvRow[]> {
  const supabase = await createClient();
  const rows: SalesCsvRow[] = [];
  const size = 1000;
  for (let offset = 0; offset < 100_000; offset += size) {
    const { data, error } = await supabase
      .from("invoices")
      .select(SELECT)
      .eq("restaurant_id", restaurantId)
      .eq("status", "issued")
      .gte("issued_at", start)
      .lt("issued_at", end)
      .order("issued_at")
      .order("sequence")
      .range(offset, offset + size - 1);
    if (error) throw new Error(`Could not export transactions: ${error.message}`);
    rows.push(...(data as unknown as InvoiceRow[]).map(toRow));
    if (data.length < size) break;
  }
  return rows;
}
