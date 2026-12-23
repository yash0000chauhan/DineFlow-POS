import "server-only";

import { createClient } from "@/lib/supabase/server";

import { type DashboardMetrics, dashboardMetricsSchema, type DashboardRange } from "./schemas";

export async function getDashboardMetrics(
  restaurantId: string,
  range: DashboardRange,
): Promise<DashboardMetrics> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_metrics", {
    p_restaurant_id: restaurantId,
    p_range: range,
  });
  if (error) throw new Error(`Could not load dashboard metrics: ${error.message}`);

  const parsed = dashboardMetricsSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Unexpected dashboard_metrics payload", parsed.error.issues);
    throw new Error("Dashboard data was in an unexpected format.");
  }
  return parsed.data;
}

export type LowStockItem = {
  id: string;
  name: string;
  unit: string;
  onHand: number;
  reorderLevel: number;
};

export async function getLowStock(restaurantId: string): Promise<LowStockItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("id, name, unit, quantity_on_hand, reorder_level")
    .eq("restaurant_id", restaurantId)
    .order("name");
  if (error) throw new Error(`Could not load inventory: ${error.message}`);

  return data
    .map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      onHand: Number(i.quantity_on_hand),
      reorderLevel: Number(i.reorder_level),
    }))
    .filter((i) => i.onHand <= i.reorderLevel);
}
