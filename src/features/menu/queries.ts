import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { MenuFilters } from "./schemas";

export type MenuCategory = {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  itemCount: number;
};

export type MenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  sku: string | null;
  sortOrder: number;
  imageUrl: string | null;
  archivedAt: string | null;
};

/** Escapes LIKE wildcards so a search for "50%" matches literally. */
function likePattern(term: string) {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function getMenu(restaurantId: string, filters: MenuFilters) {
  const supabase = await createClient();

  let itemsQuery = supabase
    .from("menu_items")
    .select(
      "id, category_id, name, description, price, is_veg, is_available, sku, sort_order, image_url, archived_at",
    )
    .eq("restaurant_id", restaurantId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (filters.q) itemsQuery = itemsQuery.ilike("name", likePattern(filters.q));
  if (filters.category) itemsQuery = itemsQuery.eq("category_id", filters.category);
  if (filters.status === "archived") itemsQuery = itemsQuery.not("archived_at", "is", null);
  else itemsQuery = itemsQuery.is("archived_at", null);
  if (filters.status === "available") itemsQuery = itemsQuery.eq("is_available", true);
  if (filters.status === "unavailable") itemsQuery = itemsQuery.eq("is_available", false);

  const [categoriesResult, itemsResult, countsResult] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("id, name, description, sort_order, is_active")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    itemsQuery,
    supabase
      .from("menu_items")
      .select("category_id")
      .eq("restaurant_id", restaurantId)
      .is("archived_at", null),
  ]);

  if (categoriesResult.error)
    throw new Error(`Could not load categories: ${categoriesResult.error.message}`);
  if (itemsResult.error) throw new Error(`Could not load menu items: ${itemsResult.error.message}`);
  if (countsResult.error)
    throw new Error(`Could not load menu counts: ${countsResult.error.message}`);

  const counts = new Map<string, number>();
  for (const row of countsResult.data)
    counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);

  const categories: MenuCategory[] = categoriesResult.data.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    sortOrder: c.sort_order,
    isActive: c.is_active,
    itemCount: counts.get(c.id) ?? 0,
  }));

  const items: MenuItem[] = itemsResult.data.map((i) => ({
    id: i.id,
    categoryId: i.category_id,
    name: i.name,
    description: i.description,
    price: i.price,
    isVeg: i.is_veg,
    isAvailable: i.is_available,
    sku: i.sku,
    sortOrder: i.sort_order,
    imageUrl: i.image_url,
    archivedAt: i.archived_at,
  }));

  // Present items in menu order: category position first, then the item's own position.
  const categoryRank = new Map(categories.map((c, index) => [c.id, index]));
  items.sort(
    (a, b) =>
      (categoryRank.get(a.categoryId) ?? Number.MAX_SAFE_INTEGER) -
        (categoryRank.get(b.categoryId) ?? Number.MAX_SAFE_INTEGER) ||
      a.sortOrder - b.sortOrder ||
      a.name.localeCompare(b.name),
  );

  return { categories, items, totalActiveItems: countsResult.data.length };
}
