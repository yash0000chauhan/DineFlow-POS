import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export type QaFixtures = {
  restaurantId: string;
  categoryId: string;
  dosaId: string;
  coffeeId: string;
  soldOutId: string;
  thaliId: string;
  tableIds: string[];
};

const CATEGORY = "QA POS";
const ITEMS = [
  { name: "QA Masala Dosa", price: 12000, is_veg: true, is_available: true },
  { name: "QA Filter Coffee", price: 6000, is_veg: true, is_available: true },
  { name: "QA Sold Out Item", price: 9900, is_veg: false, is_available: false },
  { name: "QA Veg Thali", price: 25000, is_veg: true, is_available: true },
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
    thaliId: ids[3]!,
    tableIds,
  };
}

/**
 * Cancels open orders in the QA restaurant so tables are free for the next test. Pass `createdBy`
 * to only touch orders created by one account, so suites running in parallel don't interfere.
 */
export async function cancelOpenQaOrders(
  qaOwner: Client,
  restaurantId: string,
  createdBy?: string,
) {
  let query = qaOwner
    .from("orders")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("status", "open");
  if (createdBy) query = query.eq("created_by", createdBy);
  const { data } = await query;
  for (const order of data ?? []) {
    const { error } = await qaOwner.rpc("cancel_order", {
      p_order_id: order.id,
      p_reason: "Automated test cleanup",
    });
    if (error) throw new Error(`Could not cancel QA order ${order.id}: ${error.message}`);
  }
}

const NEXT = { pending: "preparing", preparing: "ready", ready: "served" } as const;

/**
 * Moves every remaining QA kitchen ticket to served (tests settle orders but nobody cooks them),
 * so the QA kitchen display only shows what a test is currently doing.
 */
export async function serveQaTickets(qaOwner: Client, restaurantId: string) {
  for (let pass = 0; pass < 4; pass++) {
    const { data, error } = await qaOwner
      .from("order_items")
      .select("order_id, kot_number, kitchen_status")
      .eq("restaurant_id", restaurantId)
      .in("kitchen_status", ["pending", "preparing", "ready"])
      .not("sent_at", "is", null)
      .not("kot_number", "is", null);
    if (error) throw error;
    if (data.length === 0) return;
    const seen = new Set<string>();
    for (const item of data) {
      const status = item.kitchen_status as keyof typeof NEXT;
      const key = `${item.order_id}:${item.kot_number}:${status}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const { error: moveError } = await qaOwner.rpc("set_ticket_status", {
        p_order_id: item.order_id,
        p_kot_number: item.kot_number!,
        p_status: NEXT[status],
      });
      if (moveError && moveError.message !== "invalid_transition") throw moveError;
    }
  }
}
