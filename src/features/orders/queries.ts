import "server-only";

import { createClient } from "@/lib/supabase/server";
import { startOfDayInTimeZone } from "@/lib/timezone";

import { ORDERS_PAGE_SIZE, type OrdersFilter, type OrderType } from "./schemas";

export type OrderStatus = "open" | "billed" | "paid" | "cancelled";
export type KitchenStatus = "pending" | "preparing" | "ready" | "served" | "cancelled";
export type PaymentState = "not_billed" | "unpaid" | "partially_paid" | "paid";

export type PosMenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  imageUrl: string | null;
};

export type PosCategory = { id: string; name: string };

export type PosTable = {
  id: string;
  label: string;
  area: string;
  capacity: number;
  activeOrderId: string | null;
  activeOrderNumber: number | null;
};

export type OrderLine = {
  id: string;
  menuItemId: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
  notes: string | null;
  kitchenStatus: KitchenStatus;
  kotNumber: number | null;
  sentAt: string | null;
};

export type OrderDetail = {
  id: string;
  orderNumber: number;
  type: OrderType;
  status: OrderStatus;
  heldAt: string | null;
  tableId: string | null;
  tableLabel: string | null;
  guests: number | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  cancelReason: string | null;
  subtotal: number;
  createdAt: string;
  closedAt: string | null;
  staffName: string | null;
  lines: OrderLine[];
};

/**
 * Order amounts for roles allowed to see them (owner, manager, cashier, waiter). The database only
 * exposes prices through these functions, so other roles (kitchen) get empty maps.
 */
export async function orderSubtotals(orderIds: string[]): Promise<Map<string, number>> {
  if (orderIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("order_subtotals", { p_order_ids: orderIds });
  if (error) throw new Error(`Could not load order amounts: ${error.message}`);
  return new Map(data.map((r) => [r.order_id, r.subtotal]));
}

async function linePrices(orderIds: string[]): Promise<Map<string, number>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("order_line_prices", { p_order_ids: orderIds });
  if (error) throw new Error(`Could not load item prices: ${error.message}`);
  return new Map(data.map((r) => [r.order_item_id, r.unit_price]));
}

export async function getPosMenu(restaurantId: string) {
  const supabase = await createClient();
  const [categories, items] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("id, name")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("menu_items")
      .select(
        "id, category_id, name, description, price, is_veg, is_available, image_url, sort_order",
      )
      .eq("restaurant_id", restaurantId)
      .is("archived_at", null)
      .order("sort_order")
      .order("name"),
  ]);
  if (categories.error) throw new Error(`Could not load categories: ${categories.error.message}`);
  if (items.error) throw new Error(`Could not load menu: ${items.error.message}`);

  const rank = new Map(categories.data.map((c, i) => [c.id, i]));
  const menu: PosMenuItem[] = items.data
    .filter((i) => rank.has(i.category_id))
    .sort(
      (a, b) => rank.get(a.category_id)! - rank.get(b.category_id)! || a.sort_order - b.sort_order,
    )
    .map((i) => ({
      id: i.id,
      categoryId: i.category_id,
      name: i.name,
      description: i.description,
      price: i.price,
      isVeg: i.is_veg,
      isAvailable: i.is_available,
      imageUrl: i.image_url,
    }));

  return { categories: categories.data as PosCategory[], items: menu };
}

export async function getActiveTables(restaurantId: string): Promise<PosTable[]> {
  const supabase = await createClient();
  const [tables, orders] = await Promise.all([
    supabase
      .from("dining_tables")
      .select("id, label, area, capacity")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true)
      .order("sort_order")
      .order("label"),
    supabase
      .from("orders")
      .select("id, order_number, table_id")
      .eq("restaurant_id", restaurantId)
      .in("status", ["open", "billed"])
      .not("table_id", "is", null),
  ]);
  if (tables.error) throw new Error(`Could not load tables: ${tables.error.message}`);
  if (orders.error) throw new Error(`Could not load active orders: ${orders.error.message}`);

  const byTable = new Map(orders.data.map((o) => [o.table_id, o]));
  return tables.data.map((t) => ({
    id: t.id,
    label: t.label,
    area: t.area,
    capacity: t.capacity,
    activeOrderId: byTable.get(t.id)?.id ?? null,
    activeOrderNumber: byTable.get(t.id)?.order_number ?? null,
  }));
}

export async function staffNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .in("id", ids);
  if (error) throw new Error(`Could not load staff: ${error.message}`);
  return new Map(data.map((p) => [p.id, p.full_name ?? p.email ?? "Staff"]));
}

export async function getOrderDetail(
  restaurantId: string,
  orderId: string,
): Promise<OrderDetail | null> {
  const supabase = await createClient();
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, type, status, held_at, table_id, guests, customer_name, customer_phone, delivery_address, notes, cancel_reason, created_at, closed_at, created_by",
    )
    .eq("restaurant_id", restaurantId)
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(`Could not load order: ${error.message}`);
  if (!order) return null;

  const [items, table, names, prices, subtotals] = await Promise.all([
    supabase
      .from("order_items")
      .select("id, menu_item_id, item_name, quantity, notes, kitchen_status, kot_number, sent_at")
      .eq("order_id", order.id)
      .order("created_at"),
    order.table_id
      ? supabase.from("dining_tables").select("label").eq("id", order.table_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    staffNames(order.created_by ? [order.created_by] : []),
    linePrices([order.id]),
    orderSubtotals([order.id]),
  ]);
  if (items.error) throw new Error(`Could not load order items: ${items.error.message}`);

  return {
    id: order.id,
    orderNumber: order.order_number,
    type: order.type,
    status: order.status,
    heldAt: order.held_at,
    tableId: order.table_id,
    tableLabel: table.data?.label ?? null,
    guests: order.guests,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    deliveryAddress: order.delivery_address,
    notes: order.notes,
    cancelReason: order.cancel_reason,
    subtotal: subtotals.get(order.id) ?? 0,
    createdAt: order.created_at,
    closedAt: order.closed_at,
    staffName: order.created_by ? (names.get(order.created_by) ?? null) : null,
    lines: items.data.map((l) => ({
      id: l.id,
      menuItemId: l.menu_item_id,
      name: l.item_name,
      unitPrice: prices.get(l.id) ?? 0,
      quantity: l.quantity,
      notes: l.notes,
      kitchenStatus: l.kitchen_status,
      kotNumber: l.kot_number,
      sentAt: l.sent_at,
    })),
  };
}

/** Payment state from invoices and payments; only meaningful for roles that can read them (RLS). */
export async function getPaymentStates(
  orderIds: string[],
): Promise<Map<string, { state: PaymentState; total: number | null }>> {
  const result = new Map<string, { state: PaymentState; total: number | null }>();
  if (orderIds.length === 0) return result;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("order_id, total, payments(amount)")
    .in("order_id", orderIds)
    .eq("status", "issued");
  if (error) throw new Error(`Could not load payments: ${error.message}`);

  for (const id of orderIds) result.set(id, { state: "not_billed", total: null });
  for (const invoice of data) {
    const paid = invoice.payments.reduce((sum, p) => sum + p.amount, 0);
    const state: PaymentState =
      paid >= invoice.total ? "paid" : paid > 0 ? "partially_paid" : "unpaid";
    result.set(invoice.order_id, { state, total: invoice.total });
  }
  return result;
}

export type OrderListRow = {
  id: string;
  orderNumber: number;
  type: OrderType;
  status: OrderStatus;
  held: boolean;
  tableLabel: string | null;
  customerName: string | null;
  staffName: string | null;
  createdAt: string;
  subtotal: number;
};

export async function listOrders(restaurantId: string, timeZone: string, filters: OrdersFilter) {
  const supabase = await createClient();
  let query = supabase
    .from("orders")
    .select(
      "id, order_number, type, status, held_at, table_id, customer_name, created_by, created_at",
      {
        count: "exact",
      },
    )
    .eq("restaurant_id", restaurantId);

  if (filters.q) {
    if (/^#?\d+$/.test(filters.q)) {
      query = query.eq("order_number", Number(filters.q.replace("#", "")));
    } else {
      const term = filters.q.replace(/[^\p{L}\p{N} +-]/gu, "");
      query = query.or(`customer_name.ilike.%${term}%,customer_phone.ilike.%${term}%`);
    }
  }
  if (filters.status === "active") query = query.eq("status", "open");
  if (filters.status === "held") query = query.eq("status", "open").not("held_at", "is", null);
  if (filters.status === "billed" || filters.status === "paid" || filters.status === "cancelled") {
    query = query.eq("status", filters.status);
  }
  if (filters.type !== "all") query = query.eq("type", filters.type);
  if (filters.range !== "all") {
    const daysBack = filters.range === "today" ? 0 : filters.range === "7d" ? 6 : 29;
    query = query.gte(
      "created_at",
      startOfDayInTimeZone(new Date(), timeZone, daysBack).toISOString(),
    );
  }

  const from = (filters.page - 1) * ORDERS_PAGE_SIZE;
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from, from + ORDERS_PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load orders: ${error.message}`);

  const tableIds = [
    ...new Set(data.map((o) => o.table_id).filter((id): id is string => id !== null)),
  ];
  const [tables, names, subtotals] = await Promise.all([
    tableIds.length
      ? supabase.from("dining_tables").select("id, label").in("id", tableIds)
      : Promise.resolve({ data: [] as { id: string; label: string }[], error: null }),
    staffNames([
      ...new Set(data.map((o) => o.created_by).filter((id): id is string => id !== null)),
    ]),
    orderSubtotals(data.map((o) => o.id)),
  ]);
  const labels = new Map((tables.data ?? []).map((t) => [t.id, t.label]));

  const rows: OrderListRow[] = data.map((o) => ({
    id: o.id,
    orderNumber: o.order_number,
    type: o.type,
    status: o.status,
    held: o.status === "open" && o.held_at !== null,
    tableLabel: o.table_id ? (labels.get(o.table_id) ?? null) : null,
    customerName: o.customer_name,
    staffName: o.created_by ? (names.get(o.created_by) ?? null) : null,
    createdAt: o.created_at,
    subtotal: subtotals.get(o.id) ?? 0,
  }));

  return { rows, total: count ?? 0 };
}
