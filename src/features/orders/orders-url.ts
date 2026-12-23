import type { OrdersFilter } from "./schemas";

export function ordersHref(filters: OrdersFilter, patch: Partial<OrdersFilter> = {}): string {
  const next = { ...filters, page: 1, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.status !== "all") params.set("status", next.status);
  if (next.type !== "all") params.set("type", next.type);
  if (next.range !== "today") params.set("range", next.range);
  if (next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  return query ? `/orders?${query}` : "/orders";
}
