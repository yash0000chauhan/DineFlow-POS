import type { MenuFilters } from "./schemas";

/** Builds a /menu URL from filters, omitting defaults so links stay short and shareable. */
export function menuHref(filters: MenuFilters, patch: Partial<MenuFilters> = {}): string {
  const next = { ...filters, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.category) params.set("category", next.category);
  if (next.status !== "active") params.set("status", next.status);
  if (next.view !== "grid") params.set("view", next.view);
  const query = params.toString();
  return query ? `/menu?${query}` : "/menu";
}
