import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

import { URBAN_KITCHEN_ID } from "../fixtures/demo";
import { signedInClient } from "../fixtures/supabase";

type Client = SupabaseClient<Database>;

let kitchen: Client;
let waiter: Client;
let cashier: Client;
let manager: Client;
let coastalOwner: Client;
let openOrderIds: string[];

beforeAll(async () => {
  [kitchen, waiter, cashier, manager, coastalOwner] = await Promise.all([
    signedInClient("urbanKitchen"),
    signedInClient("urbanWaiter"),
    signedInClient("urbanCashier"),
    signedInClient("urbanManager"),
    signedInClient("coastalOwner"),
  ]);
  const { data } = await manager
    .from("orders")
    .select("id")
    .eq("restaurant_id", URBAN_KITCHEN_ID)
    .eq("status", "open");
  openOrderIds = data!.map((o) => o.id);
  expect(openOrderIds.length).toBeGreaterThan(0);
});

afterAll(async () => {
  await Promise.all(
    [kitchen, waiter, cashier, manager, coastalOwner].map((c) =>
      c.auth.signOut({ scope: "local" }),
    ),
  );
});

describe("order amounts through the API", () => {
  it("kitchen staff cannot select price or subtotal columns in any form", async () => {
    const attempts = [
      kitchen.from("order_items").select("unit_price").limit(1),
      kitchen.from("order_items").select("*").limit(1),
      kitchen.from("orders").select("subtotal").limit(1),
      kitchen.from("orders").select("*").limit(1),
      kitchen.from("orders").select("id, order_items(unit_price)").limit(1),
      kitchen.from("order_items").select("id").gt("unit_price", 0).limit(1),
      kitchen.from("orders").select("id").order("subtotal").limit(1),
    ];
    for (const attempt of attempts) {
      const { data, error } = await attempt;
      expect(data).toBeNull();
      expect(error?.code).toBe("42501");
    }
  });

  it("kitchen staff still read everything needed to cook", async () => {
    const { data, error } = await kitchen
      .from("order_items")
      .select("id, order_id, item_name, quantity, notes, kitchen_status, kot_number, sent_at")
      .in("order_id", openOrderIds);
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
    const orders = await kitchen
      .from("orders")
      .select("id, order_number, type, table_id, status")
      .in("id", openOrderIds);
    expect(orders.error).toBeNull();
    expect(orders.data).toHaveLength(openOrderIds.length);
  });

  it("amount functions return nothing to kitchen staff or other restaurants", async () => {
    for (const client of [kitchen, coastalOwner]) {
      const prices = await client.rpc("order_line_prices", { p_order_ids: openOrderIds });
      expect(prices.error).toBeNull();
      expect(prices.data).toEqual([]);
      const subtotals = await client.rpc("order_subtotals", { p_order_ids: openOrderIds });
      expect(subtotals.error).toBeNull();
      expect(subtotals.data).toEqual([]);
    }
    const tooMany = await manager.rpc("order_subtotals", {
      p_order_ids: Array.from({ length: 501 }, () => crypto.randomUUID()),
    });
    expect(tooMany.error?.message).toBe("too_many_orders");
  });

  it("waiters, cashiers and managers get consistent amounts", async () => {
    const results = await Promise.all(
      [waiter, cashier, manager].map((c) =>
        c.rpc("order_subtotals", { p_order_ids: openOrderIds }),
      ),
    );
    for (const r of results) {
      expect(r.error).toBeNull();
      expect(r.data).toHaveLength(openOrderIds.length);
    }
    const prices = await waiter.rpc("order_line_prices", { p_order_ids: openOrderIds });
    expect(prices.error).toBeNull();
    const byOrder = new Map<string, number>();
    const { data: lines } = await waiter
      .from("order_items")
      .select("id, order_id, quantity, kitchen_status")
      .in("order_id", openOrderIds);
    const price = new Map(prices.data!.map((p) => [p.order_item_id, p.unit_price]));
    for (const line of lines!) {
      if (line.kitchen_status === "cancelled") continue;
      byOrder.set(
        line.order_id,
        (byOrder.get(line.order_id) ?? 0) + line.quantity * price.get(line.id)!,
      );
    }
    for (const row of results[2]!.data!) expect(row.subtotal).toBe(byOrder.get(row.order_id));
  });

  it("kitchen staff see no invoices, payments, audit logs or dashboard money", async () => {
    for (const table of ["invoices", "payments", "audit_logs"] as const) {
      const { data } = await kitchen.from(table).select("id").limit(1);
      expect(data).toEqual([]);
    }
    const { data } = await kitchen.rpc("dashboard_metrics", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_range: "30d",
    });
    const metrics = data as {
      can_view_finance: boolean;
      summary: { revenue: number | null; average_order_value: number | null };
      trend: { revenue: number | null }[];
      top_items: { revenue: number | null }[];
      payment_methods: unknown[];
      recent_orders: { amount: number | null }[];
    };
    expect(metrics.can_view_finance).toBe(false);
    expect(metrics.summary.revenue).toBeNull();
    expect(metrics.summary.average_order_value).toBeNull();
    expect(metrics.trend.every((t) => t.revenue === null)).toBe(true);
    expect(metrics.top_items.every((t) => t.revenue === null)).toBe(true);
    expect(metrics.payment_methods).toEqual([]);
    expect(metrics.recent_orders.every((o) => o.amount === null)).toBe(true);
  });
});
