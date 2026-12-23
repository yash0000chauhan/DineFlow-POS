import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

import { URBAN_KITCHEN_ID } from "../fixtures/demo";
import {
  cancelOpenQaOrders,
  ensureQaFixtures,
  type QaFixtures,
  serveQaTickets,
} from "../fixtures/qa-restaurant";
import { signedInClient } from "../fixtures/supabase";

type Client = SupabaseClient<Database>;
type SaveArgs = Database["public"]["Functions"]["save_order"]["Args"];

let qa: Client;
let urbanWaiter: Client;
let urbanKitchen: Client;
let urbanManager: Client;
let coastalOwner: Client;
let fx: QaFixtures;

function args(overrides: Partial<SaveArgs> = {}): SaveArgs {
  return {
    p_restaurant_id: fx.restaurantId,
    p_client_request_id: crypto.randomUUID(),
    p_type: "takeaway",
    p_customer_name: "",
    p_customer_phone: "",
    p_delivery_address: "",
    p_notes: "",
    p_lines: [{ menu_item_id: fx.dosaId, quantity: 2, notes: "Less oil" }],
    p_action: "save",
    ...overrides,
  };
}

async function save(client: Client, a: SaveArgs) {
  const { data, error } = await client.rpc("save_order", a);
  return {
    data: data as {
      order_id: string;
      order_number: number;
      kot_number: number | null;
      subtotal: number;
      duplicate: boolean;
    } | null,
    error,
  };
}

async function lines(orderId: string) {
  const { data } = await qa
    .from("order_items")
    .select("id, menu_item_id, item_name, quantity, notes, kitchen_status, kot_number, sent_at")
    .eq("order_id", orderId)
    .order("created_at");
  const { data: prices, error } = await qa.rpc("order_line_prices", { p_order_ids: [orderId] });
  if (error) throw error;
  const byId = new Map(prices.map((p) => [p.order_item_id, p.unit_price]));
  return (data ?? []).map((l) => ({ ...l, unit_price: byId.get(l.id) }));
}

async function subtotalOf(orderId: string) {
  const { data, error } = await qa.rpc("order_subtotals", { p_order_ids: [orderId] });
  if (error) throw error;
  return data[0]?.subtotal;
}

beforeAll(async () => {
  [qa, urbanWaiter, urbanKitchen, urbanManager, coastalOwner] = await Promise.all([
    signedInClient("onboarding"),
    signedInClient("urbanWaiter"),
    signedInClient("urbanKitchen"),
    signedInClient("urbanManager"),
    signedInClient("coastalOwner"),
  ]);
  fx = await ensureQaFixtures(qa);
  await cancelOpenQaOrders(qa, fx.restaurantId);
});

beforeEach(async () => {
  await cancelOpenQaOrders(qa, fx.restaurantId);
});

afterAll(async () => {
  await cancelOpenQaOrders(qa, fx.restaurantId);
  await serveQaTickets(qa, fx.restaurantId);
  await Promise.all(
    [qa, urbanWaiter, urbanKitchen, urbanManager, coastalOwner].map((c) =>
      c.auth.signOut({ scope: "local" }),
    ),
  );
});

describe("order creation", () => {
  it("creates a takeaway order with database prices, notes and staff identity", async () => {
    const { data, error } = await save(
      qa,
      args({
        p_lines: [
          { menu_item_id: fx.dosaId, quantity: 2, notes: "Less oil", unit_price: 1 },
          { menu_item_id: fx.coffeeId, quantity: 1 },
        ],
      } as Partial<SaveArgs>),
    );
    expect(error).toBeNull();
    expect(data!.subtotal).toBe(2 * 12000 + 6000);

    const { data: order } = await qa
      .from("orders")
      .select("type, status, table_id, created_by")
      .eq("id", data!.order_id)
      .single();
    expect(order).toMatchObject({ type: "takeaway", status: "open", table_id: null });
    expect(await subtotalOf(data!.order_id)).toBe(30000);
    const { data: me } = await qa.auth.getUser();
    expect(order!.created_by).toBe(me.user!.id);

    const saved = await lines(data!.order_id);
    expect(saved.map((l) => [l.item_name, l.unit_price, l.quantity, l.notes])).toEqual([
      ["QA Masala Dosa", 12000, 2, "Less oil"],
      ["QA Filter Coffee", 6000, 1, null],
    ]);
    expect(saved.every((l) => l.sent_at === null && l.kot_number === null)).toBe(true);
  });

  it("creates a dine-in order and marks the table occupied", async () => {
    const { data, error } = await save(
      qa,
      args({ p_type: "dine_in", p_table_id: fx.tableIds[0]!, p_guests: 3 }),
    );
    expect(error).toBeNull();
    const { data: table } = await qa
      .from("dining_tables")
      .select("status")
      .eq("id", fx.tableIds[0]!)
      .single();
    expect(table?.status).toBe("occupied");
    const { data: order } = await qa
      .from("orders")
      .select("guests, table_id")
      .eq("id", data!.order_id)
      .single();
    expect(order).toEqual({ guests: 3, table_id: fx.tableIds[0] });
  });

  it("creates a delivery order and links the customer by phone", async () => {
    const phone = "+91 90000 77001";
    const { data, error } = await save(
      qa,
      args({
        p_type: "delivery",
        p_customer_name: "QA Delivery Guest",
        p_customer_phone: phone,
        p_delivery_address: "12 Test Street, Mumbai",
      }),
    );
    expect(error).toBeNull();
    const { data: order } = await qa
      .from("orders")
      .select("customer_name, customer_phone, delivery_address, customer_id")
      .eq("id", data!.order_id)
      .single();
    expect(order).toMatchObject({
      customer_phone: phone,
      delivery_address: "12 Test Street, Mumbai",
    });
    expect(order!.customer_id).not.toBeNull();
  });

  it("validates order-type requirements", async () => {
    expect(
      (await save(qa, args({ p_type: "delivery", p_customer_name: "A" }))).error?.message,
    ).toBe("customer_required");
    expect((await save(qa, args({ p_type: "dine_in" }))).error?.message).toBe("table_required");
    expect((await save(qa, args({ p_table_id: fx.tableIds[0]! }))).error?.message).toBe(
      "table_not_allowed",
    );
    expect((await save(qa, args({ p_lines: [] }))).error?.message).toBe("empty_order");
  });

  it("rejects invalid quantities and unavailable or foreign items", async () => {
    for (const quantity of [0, -1, 100, 1.5, "2"]) {
      const { error } = await save(qa, args({ p_lines: [{ menu_item_id: fx.dosaId, quantity }] }));
      expect(error?.message, String(quantity)).toBe("invalid_quantity");
    }
    const soldOut = await save(
      qa,
      args({ p_lines: [{ menu_item_id: fx.soldOutId, quantity: 1 }] }),
    );
    expect(soldOut.error?.message).toBe("item_unavailable");

    const { data: urbanItem } = await urbanWaiter
      .from("menu_items")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .limit(1)
      .single();
    const foreign = await save(
      qa,
      args({ p_lines: [{ menu_item_id: urbanItem!.id, quantity: 1 }] }),
    );
    expect(foreign.error?.message).toBe("item_unavailable");

    const garbage = await save(
      qa,
      args({ p_lines: [{ menu_item_id: "not-a-uuid", quantity: 1 }] }),
    );
    expect(garbage.error?.message).toBe("invalid_lines");

    const { count } = await qa
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", fx.restaurantId)
      .eq("status", "open");
    expect(count).toBe(0);
  });
});

describe("duplicate and concurrent protection", () => {
  it("returns the same order when a request is retried", async () => {
    const a = args();
    const first = await save(qa, a);
    const second = await save(qa, a);
    expect(second.data!.order_id).toBe(first.data!.order_id);
    expect(second.data!.duplicate).toBe(true);
    const { count } = await qa
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("client_request_id", a.p_client_request_id!);
    expect(count).toBe(1);
  });

  it("allows only one active order per table under concurrent requests", async () => {
    const table = fx.tableIds[1]!;
    const results = await Promise.all(
      Array.from({ length: 4 }, () => save(qa, args({ p_type: "dine_in", p_table_id: table }))),
    );
    const ok = results.filter((r) => !r.error);
    const rejected = results.filter((r) => r.error);
    expect(ok).toHaveLength(1);
    expect(rejected.every((r) => r.error?.message === "table_occupied")).toBe(true);
    const { count } = await qa
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("table_id", table)
      .eq("status", "open");
    expect(count).toBe(1);
  });
});

describe("kitchen tickets", () => {
  it("tickets each line once and only new lines on later sends", async () => {
    const created = await save(qa, args({ p_action: "send" }));
    expect(created.data!.kot_number).not.toBeNull();
    const firstKot = created.data!.kot_number;

    const resend = await qa.rpc("send_order_to_kitchen", { p_order_id: created.data!.order_id });
    expect((resend.data as { kot_number: number | null }).kot_number).toBeNull();

    const added = await save(
      qa,
      args({
        p_order_id: created.data!.order_id,
        p_lines: [{ menu_item_id: fx.coffeeId, quantity: 3 }],
        p_action: "send",
      }),
    );
    expect(added.error).toBeNull();
    expect(added.data!.kot_number).toBeGreaterThan(firstKot!);

    const all = await lines(created.data!.order_id);
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({
      item_name: "QA Masala Dosa",
      quantity: 2,
      kot_number: firstKot,
    });
    expect(all[1]).toMatchObject({
      item_name: "QA Filter Coffee",
      quantity: 3,
      kot_number: added.data!.kot_number,
    });
    expect(added.data!.subtotal).toBe(2 * 12000 + 3 * 6000);
  });

  it("keeps sent lines immutable when unsent lines are edited", async () => {
    const created = await save(qa, args({ p_action: "send" }));
    const update = await save(qa, args({ p_order_id: created.data!.order_id, p_lines: [] }));
    expect(update.error).toBeNull();
    const all = await lines(created.data!.order_id);
    expect(all).toHaveLength(1);
    expect(all[0]!.quantity).toBe(2);
  });

  it("lets a hold be resumed and marks held orders", async () => {
    const held = await save(qa, args({ p_action: "hold" }));
    const { data: order } = await qa
      .from("orders")
      .select("held_at")
      .eq("id", held.data!.order_id)
      .single();
    expect(order!.held_at).not.toBeNull();
    await save(qa, args({ p_order_id: held.data!.order_id, p_action: "save" }));
    const { data: resumed } = await qa
      .from("orders")
      .select("held_at")
      .eq("id", held.data!.order_id)
      .single();
    expect(resumed!.held_at).toBeNull();
  });
});

describe("cancellation and finalized orders", () => {
  it("cancels with a reason, frees the table and writes an audit entry", async () => {
    const created = await save(
      qa,
      args({ p_type: "dine_in", p_table_id: fx.tableIds[2]!, p_action: "send" }),
    );
    const noReason = await qa.rpc("cancel_order", {
      p_order_id: created.data!.order_id,
      p_reason: " ",
    });
    expect(noReason.error?.message).toBe("reason_required");

    const { error } = await qa.rpc("cancel_order", {
      p_order_id: created.data!.order_id,
      p_reason: "Guest left",
    });
    expect(error).toBeNull();
    const { data: order } = await qa
      .from("orders")
      .select("status, cancel_reason, closed_at")
      .eq("id", created.data!.order_id)
      .single();
    expect(order).toMatchObject({ status: "cancelled", cancel_reason: "Guest left" });
    const { data: table } = await qa
      .from("dining_tables")
      .select("status")
      .eq("id", fx.tableIds[2]!)
      .single();
    expect(table?.status).toBe("available");
    expect(
      (await lines(created.data!.order_id)).every((l) => l.kitchen_status === "cancelled"),
    ).toBe(true);

    const { data: audit } = await qa
      .from("audit_logs")
      .select("metadata")
      .eq("entity_id", created.data!.order_id)
      .eq("action", "orders.cancel")
      .single();
    expect(audit?.metadata).toMatchObject({ reason: "Guest left" });

    const edit = await save(qa, args({ p_order_id: created.data!.order_id }));
    expect(edit.error?.message).toBe("order_finalized");
  });

  it("rejects editing or cancelling a paid order", async () => {
    const { data: paid } = await urbanWaiter
      .from("orders")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "paid")
      .limit(1)
      .single();
    const edit = await save(
      urbanWaiter,
      args({ p_restaurant_id: URBAN_KITCHEN_ID, p_order_id: paid!.id }),
    );
    expect(edit.error?.message).toBe("order_finalized");
    const cancel = await urbanManager.rpc("cancel_order", {
      p_order_id: paid!.id,
      p_reason: "Should not work",
    });
    expect(cancel.error?.message).toBe("order_finalized");
  });

  it("requires a manager to cancel orders with food already in the kitchen", async () => {
    const { data: open } = await urbanWaiter
      .from("orders")
      .select("id, order_items!inner(sent_at)")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "open")
      .not("order_items.sent_at", "is", null)
      .limit(1)
      .single();
    const { error } = await urbanWaiter.rpc("cancel_order", {
      p_order_id: open!.id,
      p_reason: "Testing permissions",
    });
    expect(error?.message).toBe("manager_required");
    const { data: still } = await urbanWaiter
      .from("orders")
      .select("status")
      .eq("id", open!.id)
      .single();
    expect(still?.status).toBe("open");
  });
});

describe("authorization and isolation", () => {
  it("kitchen staff cannot create, edit or cancel orders", async () => {
    const create = await save(urbanKitchen, args({ p_restaurant_id: URBAN_KITCHEN_ID }));
    expect(create.error?.message).toBe("forbidden");
    const { data: open } = await urbanKitchen
      .from("orders")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "open")
      .limit(1)
      .single();
    const cancel = await urbanKitchen.rpc("cancel_order", {
      p_order_id: open!.id,
      p_reason: "Not allowed",
    });
    expect(cancel.error?.message).toBe("forbidden");
  });

  it("other restaurants cannot create orders here or touch existing ones", async () => {
    const create = await save(coastalOwner, args());
    expect(create.error?.message).toBe("forbidden");
    const { data: open } = await urbanWaiter
      .from("orders")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "open")
      .limit(1)
      .single();
    const edit = await save(coastalOwner, args({ p_order_id: open!.id }));
    expect(edit.error?.message).toBe("order_not_found");
    const cancel = await coastalOwner.rpc("cancel_order", {
      p_order_id: open!.id,
      p_reason: "Cross tenant",
    });
    expect(cancel.error?.message).toBe("order_not_found");
    const { data: urbanTable } = await urbanWaiter
      .from("dining_tables")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .limit(1)
      .single();
    const foreignTable = await save(qa, args({ p_type: "dine_in", p_table_id: urbanTable!.id }));
    expect(foreignTable.error?.message).toBe("table_unavailable");
  });

  it("orders, lines and table status cannot be written directly", async () => {
    const insert = await urbanManager
      .from("orders")
      .insert({ restaurant_id: URBAN_KITCHEN_ID, order_number: 999999 });
    expect(insert.error?.code).toBe("42501");
    const status = await urbanManager
      .from("dining_tables")
      .update({ status: "available" })
      .eq("restaurant_id", URBAN_KITCHEN_ID);
    expect(status.error?.code).toBe("42501");
    const { data: line } = await urbanManager
      .from("order_items")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .limit(1)
      .single();
    const price = await urbanManager
      .from("order_items")
      .update({ unit_price: 1 })
      .eq("id", line!.id)
      .select("id");
    expect(price.error !== null || (price.data ?? []).length === 0).toBe(true);
  });

  it("occupied tables cannot be deactivated", async () => {
    const { data: occupied } = await urbanManager
      .from("dining_tables")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "occupied")
      .limit(1)
      .single();
    const { error } = await urbanManager
      .from("dining_tables")
      .update({ is_active: false })
      .eq("id", occupied!.id);
    expect(error?.message).toBe("table_occupied");
  });
});

describe("price history and dashboard", () => {
  it("keeps order line prices when the menu price changes", async () => {
    const created = await save(qa, args());
    await qa.from("menu_items").update({ price: 15000 }).eq("id", fx.dosaId);
    try {
      expect((await lines(created.data!.order_id))[0]!.unit_price).toBe(12000);
      expect(await subtotalOf(created.data!.order_id)).toBe(24000);
    } finally {
      await qa.from("menu_items").update({ price: 12000 }).eq("id", fx.dosaId);
    }
  });

  it("dashboard reflects new open orders and table occupancy", async () => {
    const before = (
      await qa.rpc("dashboard_metrics", { p_restaurant_id: fx.restaurantId, p_range: "today" })
    ).data as {
      summary: { open_orders: number; tables_occupied: number };
    };
    await save(qa, args({ p_type: "dine_in", p_table_id: fx.tableIds[0]! }));
    const after = (
      await qa.rpc("dashboard_metrics", { p_restaurant_id: fx.restaurantId, p_range: "today" })
    ).data as typeof before;
    expect(after.summary.open_orders).toBe(before.summary.open_orders + 1);
    expect(after.summary.tables_occupied).toBe(before.summary.tables_occupied + 1);
  });
});
