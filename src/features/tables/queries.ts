import "server-only";

import { orderSubtotals } from "@/features/orders/queries";
import { createClient } from "@/lib/supabase/server";

export type FloorTable = {
  id: string;
  label: string;
  area: string;
  capacity: number;
  sortOrder: number;
  isActive: boolean;
  order: {
    id: string;
    orderNumber: number;
    subtotal: number;
    held: boolean;
    openedAt: string;
    itemCount: number;
  } | null;
};

/** Tables with their single active order (the database allows at most one per table). */
export async function getFloor(restaurantId: string): Promise<FloorTable[]> {
  const supabase = await createClient();
  const [tables, orders] = await Promise.all([
    supabase
      .from("dining_tables")
      .select("id, label, area, capacity, sort_order, is_active")
      .eq("restaurant_id", restaurantId)
      .order("sort_order")
      .order("label"),
    supabase
      .from("orders")
      .select(
        "id, order_number, held_at, created_at, table_id, order_items(quantity, kitchen_status)",
      )
      .eq("restaurant_id", restaurantId)
      .in("status", ["open", "billed"])
      .not("table_id", "is", null),
  ]);
  if (tables.error) throw new Error(`Could not load tables: ${tables.error.message}`);
  if (orders.error) throw new Error(`Could not load active orders: ${orders.error.message}`);

  const subtotals = await orderSubtotals(orders.data.map((o) => o.id));
  const byTable = new Map(orders.data.map((o) => [o.table_id, o]));
  return tables.data.map((t) => {
    const o = byTable.get(t.id);
    return {
      id: t.id,
      label: t.label,
      area: t.area,
      capacity: t.capacity,
      sortOrder: t.sort_order,
      isActive: t.is_active,
      order: o
        ? {
            id: o.id,
            orderNumber: o.order_number,
            subtotal: subtotals.get(o.id) ?? 0,
            held: o.held_at !== null,
            openedAt: o.created_at,
            itemCount: o.order_items
              .filter((i) => i.kitchen_status !== "cancelled")
              .reduce((sum, i) => sum + i.quantity, 0),
          }
        : null,
    };
  });
}
