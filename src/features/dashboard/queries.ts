import "server-only";

import type { Role } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

function unwrap<T>(
  label: string,
  result: { data: T | null; error: { message: string } | null },
): T {
  if (result.error || result.data === null) {
    throw new Error(`Could not load ${label}: ${result.error?.message ?? "no data returned"}`);
  }
  return result.data;
}

function count(label: string, result: { count: number | null; error: { message: string } | null }) {
  if (result.error) throw new Error(`Could not load ${label}: ${result.error.message}`);
  return result.count ?? 0;
}

export type TeamMember = { id: string; name: string; email: string | null; role: Role };
export type LowStockItem = {
  id: string;
  name: string;
  unit: string;
  onHand: number;
  reorderLevel: number;
};

export async function getDashboardOverview(
  restaurantId: string,
  options: { includeInventory: boolean },
) {
  const supabase = await createClient();

  const [menuTotal, menuAvailable, categories, tables, members, customers, inventory] =
    await Promise.all([
      supabase
        .from("menu_items")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId),
      supabase
        .from("menu_items")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("is_available", true),
      supabase
        .from("menu_categories")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true),
      supabase
        .from("dining_tables")
        .select("area, capacity")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true),
      supabase
        .from("restaurant_members")
        .select("id, role, profiles(full_name, email)")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId),
      options.includeInventory
        ? supabase
            .from("inventory_items")
            .select("id, name, unit, quantity_on_hand, reorder_level")
            .eq("restaurant_id", restaurantId)
            .order("name")
        : Promise.resolve({ data: [], error: null }),
    ]);

  const tableRows = unwrap("tables", tables);
  const areas = new Map<string, number>();
  for (const t of tableRows) areas.set(t.area, (areas.get(t.area) ?? 0) + 1);

  const team: TeamMember[] = unwrap("team", members).map((m) => ({
    id: m.id,
    name: m.profiles?.full_name ?? m.profiles?.email ?? "Unnamed member",
    email: m.profiles?.email ?? null,
    role: m.role,
  }));

  const lowStock: LowStockItem[] = unwrap("inventory", inventory)
    .map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      onHand: Number(i.quantity_on_hand),
      reorderLevel: Number(i.reorder_level),
    }))
    .filter((i) => i.onHand <= i.reorderLevel);

  return {
    menu: {
      total: count("menu items", menuTotal),
      available: count("available menu items", menuAvailable),
      categories: count("categories", categories),
    },
    floor: {
      tables: tableRows.length,
      seats: tableRows.reduce((sum, t) => sum + t.capacity, 0),
      areas: [...areas.entries()].map(([name, tableCount]) => ({ name, tables: tableCount })),
    },
    team,
    customers: count("customers", customers),
    lowStock,
  };
}

export type DashboardOverview = Awaited<ReturnType<typeof getDashboardOverview>>;
