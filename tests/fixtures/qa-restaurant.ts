import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export type QaFixtures = {
  restaurantId: string;
  categoryId: string;
  dosaId: string;
  coffeeId: string;
  soldOutId: string;
  tableIds: string[];
};

const CATEGORY = "QA POS";
const ITEMS = [
  { name: "QA Masala Dosa", price: 12000, is_veg: true, is_available: true },
  { name: "QA Filter Coffee", price: 6000, is_veg: true, is_available: true },
  { name: "QA Sold Out Item", price: 9900, is_veg: false, is_available: false },
] as const;
const TABLES = ["Q1", "Q2", "Q3"];

/**
 * Idempotently prepares menu items and tables in the QA owner's restaurant so order tests never
 * touch the demo restaurants. Restores anything a previous run archived or deactivated.
 */
export async function ensureQaFixtures(qaOwner: Client): Promise<QaFixtures> {
  const { data: membership, error: memberError } = await qaOwner
    .from("restaurant_members")
    .select("restaurant_id, restaurants(name)")
    .eq("role", "owner")
    .limit(1)
    .single();
  if (memberError) throw memberError;
  const restaurantId = membership.restaurant_id;

  let { data: category } = await qaOwner
    .from("menu_categories")
    .select("id, is_active")
    .eq("restaurant_id", restaurantId)
    .eq("name", CATEGORY)
    .maybeSingle();
  if (!category) {
    const created = await qaOwner
      .from("menu_categories")
      .insert({ restaurant_id: restaurantId, name: CATEGORY, sort_order: 0 })
      .select("id, is_active")
      .single();
    if (created.error) throw created.error;
    category = created.data;
  } else if (!category.is_active) {
    await qaOwner.from("menu_categories").update({ is_active: true }).eq("id", category.id);
  }

  const ids: string[] = [];
  for (const item of ITEMS) {
    const existing = await qaOwner
      .from("menu_items")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .eq("category_id", category.id)
      .eq("name", item.name)
      .maybeSingle();
    if (existing.data) {
      const { error } = await qaOwner
        .from("menu_items")
        .update({ price: item.price, is_available: item.is_available, archived_at: null })
        .eq("id", existing.data.id);
      if (error) throw error;
      ids.push(existing.data.id);
    } else {
      const created = await qaOwner
        .from("menu_items")
        .insert({ restaurant_id: restaurantId, category_id: category.id, ...item })
        .select("id")
        .single();
      if (created.error) throw created.error;
      ids.push(created.data.id);
    }
  }

  const tableIds: string[] = [];
  for (const [index, label] of TABLES.entries()) {
    const existing = await qaOwner
      .from("dining_tables")
      .select("id, is_active")
      .eq("restaurant_id", restaurantId)
      .eq("label", label)
      .maybeSingle();
    if (existing.data) {
      if (!existing.data.is_active) {
        await qaOwner.from("dining_tables").update({ is_active: true }).eq("id", existing.data.id);
      }
      tableIds.push(existing.data.id);
    } else {
      const created = await qaOwner
        .from("dining_tables")
        .insert({ restaurant_id: restaurantId, label, area: "QA", capacity: 4, sort_order: index })
        .select("id")
        .single();
      if (created.error) throw created.error;
      tableIds.push(created.data.id);
    }
  }

  return {
    restaurantId,
    categoryId: category.id,
    dosaId: ids[0]!,
    coffeeId: ids[1]!,
    soldOutId: ids[2]!,
    tableIds,
  };
}

/** Cancels every open order in the QA restaurant so tables are free for the next test. */
export async function cancelOpenQaOrders(qaOwner: Client, restaurantId: string) {
  const { data } = await qaOwner
    .from("orders")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("status", "open");
  for (const order of data ?? []) {
    const { error } = await qaOwner.rpc("cancel_order", {
      p_order_id: order.id,
      p_reason: "Automated test cleanup",
    });
    if (error) throw new Error(`Could not cancel QA order ${order.id}: ${error.message}`);
  }
}
