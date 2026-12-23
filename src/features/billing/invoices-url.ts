import type { InvoicesFilter } from "./schemas";

export function invoicesHref(filters: InvoicesFilter, patch: Partial<InvoicesFilter> = {}): string {
  const next = { ...filters, page: 1, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.method !== "all") params.set("method", next.method);
  if (next.range !== "30d") params.set("range", next.range);
  if (next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  return query ? `/invoices?${query}` : "/invoices";
}
