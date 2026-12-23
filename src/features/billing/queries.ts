import "server-only";

import type { OrderType } from "@/features/orders/schemas";
import { staffNames } from "@/features/orders/queries";
import { createClient } from "@/lib/supabase/server";
import { startOfDayInTimeZone } from "@/lib/timezone";

import { buildInvoiceView, type InvoicePayment, type InvoiceView } from "./invoice-model";
import { INVOICES_PAGE_SIZE, type InvoicesFilter } from "./schemas";

const INVOICE_COLUMNS =
  "id, order_id, invoice_number, status, issued_at, void_reason, subtotal, discount, service_charge, tax, total, tax_rate_bps, service_charge_bps, snapshot, issued_by";

/** Full invoice for display, PDF and printing. Null when missing or not readable (RLS). */
export async function getInvoice(
  restaurantId: string,
  invoiceId: string,
  defaults: { currency: string; timeZone: string },
): Promise<InvoiceView | null> {
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("invoices")
    .select(INVOICE_COLUMNS)
    .eq("restaurant_id", restaurantId)
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw new Error(`Could not load invoice: ${error.message}`);
  if (!row) return null;

  const [payments, names] = await Promise.all([
    supabase
      .from("payments")
      .select("method, amount, tendered, reference, created_at")
      .eq("invoice_id", row.id)
      .order("created_at")
      .order("method"),
    staffNames(row.issued_by ? [row.issued_by] : []),
  ]);
  if (payments.error) throw new Error(`Could not load payments: ${payments.error.message}`);

  return buildInvoiceView(
    row,
    payments.data.map((p): InvoicePayment => ({
      method: p.method,
      amount: p.amount,
      tendered: p.tendered,
      reference: p.reference,
    })),
    { ...defaults, cashier: row.issued_by ? (names.get(row.issued_by) ?? null) : null },
  );
}

export async function getInvoiceIdForOrder(orderId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id")
    .eq("order_id", orderId)
    .eq("status", "issued")
    .maybeSingle();
  if (error) throw new Error(`Could not load invoice: ${error.message}`);
  return data?.id ?? null;
}

export type InvoiceListRow = {
  id: string;
  invoiceNumber: string;
  issuedAt: string;
  status: "issued" | "void";
  total: number;
  orderId: string;
  orderNumber: number | null;
  orderType: OrderType | null;
  methods: string[];
};

export async function listInvoices(
  restaurantId: string,
  timeZone: string,
  filters: InvoicesFilter,
) {
  const supabase = await createClient();
  const select =
    filters.method === "all"
      ? "id, invoice_number, issued_at, status, total, order_id, orders(order_number, type), payments(method)"
      : "id, invoice_number, issued_at, status, total, order_id, orders(order_number, type), payments(method), matched:payments!inner(method)";
  let query = supabase
    .from("invoices")
    .select(select, { count: "exact" })
    .eq("restaurant_id", restaurantId);

  if (filters.method !== "all") query = query.eq("matched.method", filters.method);
  if (filters.q) {
    const digits = filters.q.replace(/^#/, "");
    if (/^\d{1,12}$/.test(digits)) {
      const { data: orders, error } = await supabase
        .from("orders")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .eq("order_number", Number(digits));
      if (error) throw new Error(`Could not search orders: ${error.message}`);
      const ids = orders.map((o) => o.id);
      query = ids.length
        ? query.or(`invoice_number.ilike.%${filters.q}%,order_id.in.(${ids.join(",")})`)
        : query.ilike("invoice_number", `%${filters.q}%`);
    } else {
      query = query.ilike("invoice_number", `%${filters.q}%`);
    }
  }
  if (filters.range !== "all") {
    const daysBack = filters.range === "today" ? 0 : filters.range === "7d" ? 6 : 29;
    query = query.gte(
      "issued_at",
      startOfDayInTimeZone(new Date(), timeZone, daysBack).toISOString(),
    );
  }

  const from = (filters.page - 1) * INVOICES_PAGE_SIZE;
  const { data, error, count } = await query
    .order("issued_at", { ascending: false })
    .order("sequence", { ascending: false })
    .range(from, from + INVOICES_PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load invoices: ${error.message}`);

  type Row = {
    id: string;
    invoice_number: string;
    issued_at: string;
    status: "issued" | "void";
    total: number;
    order_id: string;
    orders: { order_number: number; type: OrderType } | null;
    payments: { method: string }[];
  };
  const rows: InvoiceListRow[] = (data as unknown as Row[]).map((r) => ({
    id: r.id,
    invoiceNumber: r.invoice_number,
    issuedAt: r.issued_at,
    status: r.status,
    total: r.total,
    orderId: r.order_id,
    orderNumber: r.orders?.order_number ?? null,
    orderType: r.orders?.type ?? null,
    methods: [...new Set(r.payments.map((p) => p.method))],
  }));
  return { rows, total: count ?? 0 };
}
