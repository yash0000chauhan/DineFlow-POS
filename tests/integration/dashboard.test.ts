import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { dashboardMetricsSchema } from "@/features/dashboard/schemas";
import type { Database } from "@/types/database";

import { SPICE_ROUTE_ID, URBAN_KITCHEN_ID } from "../fixtures/demo";
import { signedInClient } from "../fixtures/supabase";

type Client = SupabaseClient<Database>;

let owner: Client;
let kitchen: Client;
let spiceOwner: Client;

/** PostgREST caps responses at 1000 rows; page through to get every row. */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

async function metrics(client: Client, restaurantId: string, range: string) {
  const { data, error } = await client.rpc("dashboard_metrics", {
    p_restaurant_id: restaurantId,
    p_range: range,
  });
  if (error) throw error;
  return dashboardMetricsSchema.parse(data);
}

beforeAll(async () => {
  owner = await signedInClient("urbanOwner");
  kitchen = await signedInClient("urbanKitchen");
  spiceOwner = await signedInClient("owner");
});

afterAll(async () => {
  await Promise.all([owner, kitchen, spiceOwner].map((c) => c.auth.signOut({ scope: "local" })));
});

describe("dashboard_metrics matches the underlying rows", () => {
  it("revenue, invoice count, AOV and completed orders for the last 30 days", async () => {
    const m = await metrics(owner, URBAN_KITCHEN_ID, "30d");
    const { start, end } = m.range;

    const invoices = await fetchAll<{ total: number }>((from, to) =>
      owner
        .from("invoices")
        .select("total")
        .eq("restaurant_id", URBAN_KITCHEN_ID)
        .eq("status", "issued")
        .gte("issued_at", start)
        .lt("issued_at", end)
        .range(from, to),
    );
    const revenue = invoices.reduce((sum, i) => sum + i.total, 0);
    expect(invoices.length).toBeGreaterThan(100);
    expect(m.summary.revenue).toBe(revenue);
    expect(m.summary.invoice_count).toBe(invoices.length);
    expect(m.summary.average_order_value).toBe(Math.round(revenue / invoices.length));

    const { count: paidOrders } = await owner
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "paid")
      .gte("closed_at", start)
      .lt("closed_at", end);
    expect(m.summary.completed_orders).toBe(paidOrders);

    expect(m.trend).toHaveLength(30);
    expect(m.trend.reduce((sum, p) => sum + (p.revenue ?? 0), 0)).toBe(revenue);
    expect(m.trend.reduce((sum, p) => sum + p.orders, 0)).toBe(paidOrders);
  });

  it("payment method totals equal recorded payments", async () => {
    const m = await metrics(owner, URBAN_KITCHEN_ID, "7d");
    const payments = await fetchAll<{
      method: string;
      amount: number;
      invoices: { status: string } | null;
    }>((from, to) =>
      owner
        .from("payments")
        .select("method, amount, invoices!inner(status)")
        .eq("restaurant_id", URBAN_KITCHEN_ID)
        .eq("invoices.status", "issued")
        .gte("created_at", m.range.start)
        .lt("created_at", m.range.end)
        .range(from, to),
    );
    const byMethod = new Map<string, number>();
    for (const p of payments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
    expect(m.payment_methods.length).toBe(byMethod.size);
    for (const row of m.payment_methods) expect(row.amount).toBe(byMethod.get(row.method));
  });

  it("best sellers are ranked by quantity sold", async () => {
    const m = await metrics(owner, URBAN_KITCHEN_ID, "30d");
    const items = await fetchAll<{ item_name: string; quantity: number }>((from, to) =>
      owner
        .from("order_items")
        .select("item_name, quantity, orders!inner(status, closed_at)")
        .eq("restaurant_id", URBAN_KITCHEN_ID)
        .eq("orders.status", "paid")
        .gte("orders.closed_at", m.range.start)
        .lt("orders.closed_at", m.range.end)
        .neq("kitchen_status", "cancelled")
        .range(from, to),
    );
    const totals = new Map<string, number>();
    for (const i of items) totals.set(i.item_name, (totals.get(i.item_name) ?? 0) + i.quantity);
    const best = Math.max(...totals.values());

    expect(m.top_items).toHaveLength(5);
    expect(m.top_items[0]?.quantity).toBe(best);
    for (const item of m.top_items) expect(item.quantity).toBe(totals.get(item.name));
    const quantities = m.top_items.map((i) => i.quantity);
    expect([...quantities].sort((a, b) => b - a)).toEqual(quantities);
  });

  it("occupancy and recent orders reflect live data", async () => {
    const m = await metrics(owner, URBAN_KITCHEN_ID, "today");
    const { data: tables } = await owner
      .from("dining_tables")
      .select("status")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("is_active", true);
    expect(m.summary.tables_total).toBe(tables!.length);
    expect(m.summary.tables_occupied).toBe(tables!.filter((t) => t.status === "occupied").length);
    expect(m.trend).toHaveLength(24);
    expect(m.recent_orders.length).toBeLessThanOrEqual(8);
    const times = m.recent_orders.map((o) => o.created_at);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it("returns honest zeros for a restaurant without transactions", async () => {
    const m = await metrics(spiceOwner, SPICE_ROUTE_ID, "30d");
    expect(m.summary.revenue).toBe(0);
    expect(m.summary.completed_orders).toBe(0);
    expect(m.summary.average_order_value).toBeNull();
    expect(m.top_items).toEqual([]);
    expect(m.payment_methods).toEqual([]);
    expect(m.trend.every((p) => p.revenue === 0 && p.orders === 0)).toBe(true);
  });
});

describe("dashboard_metrics authorization", () => {
  it("hides financial figures from kitchen staff", async () => {
    const m = await metrics(kitchen, URBAN_KITCHEN_ID, "7d");
    expect(m.can_view_finance).toBe(false);
    expect(m.summary.revenue).toBeNull();
    expect(m.summary.average_order_value).toBeNull();
    expect(m.payment_methods).toEqual([]);
    expect(m.top_items.every((i) => i.revenue === null)).toBe(true);
    expect(m.recent_orders.every((o) => o.amount === null)).toBe(true);
    expect(m.trend.every((p) => p.revenue === null)).toBe(true);
    expect(m.summary.completed_orders).toBeGreaterThan(0);
  });

  it("rejects members of other restaurants", async () => {
    const { error } = await spiceOwner.rpc("dashboard_metrics", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_range: "7d",
    });
    expect(error?.code).toBe("42501");
  });

  it("rejects unsupported ranges", async () => {
    const { error } = await owner.rpc("dashboard_metrics", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_range: "365d",
    });
    expect(error?.code).toBe("22023");
  });
});
