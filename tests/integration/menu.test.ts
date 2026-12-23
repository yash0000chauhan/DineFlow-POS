import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

import { SPICE_ROUTE_ID, URBAN_KITCHEN_ID } from "../fixtures/demo";
import { signedInClient } from "../fixtures/supabase";

type Client = SupabaseClient<Database>;

const ITEM_NAME = "Paneer Tikka";
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0x0f, 0x00, 0x00,
  0x01, 0x01, 0x00, 0x05, 0x18, 0xd8, 0x4d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

let manager: Client;
let waiter: Client;
let cashier: Client;
let kitchen: Client;
let coastalOwner: Client;
let item: { id: string; price: number; category_id: string };
const uploaded: string[] = [];

beforeAll(async () => {
  [manager, waiter, cashier, kitchen, coastalOwner] = await Promise.all([
    signedInClient("urbanManager"),
    signedInClient("urbanWaiter"),
    signedInClient("urbanCashier"),
    signedInClient("urbanKitchen"),
    signedInClient("coastalOwner"),
  ]);
  const { data, error } = await manager
    .from("menu_items")
    .select("id, price, category_id")
    .eq("restaurant_id", URBAN_KITCHEN_ID)
    .eq("name", ITEM_NAME)
    .single();
  if (error) throw error;
  item = data;
});

afterAll(async () => {
  await manager.from("menu_items").update({ price: item.price }).eq("id", item.id);
  if (uploaded.length) {
    const { data, error } = await manager.storage.from("menu-images").remove(uploaded);
    if (error || data?.length !== uploaded.length) {
      throw new Error(
        `Test uploads were not cleaned up: ${error?.message ?? `${data?.length ?? 0}/${uploaded.length} removed`}`,
      );
    }
  }
  await Promise.all(
    [manager, waiter, cashier, kitchen, coastalOwner].map((c) =>
      c.auth.signOut({ scope: "local" }),
    ),
  );
});

describe("menu price changes", () => {
  it("never rewrite historical order lines or invoices", async () => {
    const recent = await manager
      .from("order_items")
      .select("id, order_id")
      .eq("menu_item_id", item.id)
      .order("created_at")
      .limit(20);
    const ids = new Set(recent.data!.map((l) => l.id));
    const linePrices = async () => {
      const { data, error } = await manager.rpc("order_line_prices", {
        p_order_ids: [...new Set(recent.data!.map((l) => l.order_id))],
      });
      if (error) throw error;
      return data
        .filter((l) => ids.has(l.order_item_id))
        .map((l) => ({ id: l.order_item_id, unit_price: l.unit_price }));
    };
    const before = { data: await linePrices() };
    expect(before.data.length).toBe(ids.size);
    expect(before.data.length).toBeGreaterThan(0);
    expect(before.data!.every((l) => l.unit_price === item.price)).toBe(true);
    const invoiceBefore = await manager
      .from("invoices")
      .select("id, total, snapshot")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .order("issued_at")
      .limit(1)
      .single();

    const newPrice = item.price + 5000;
    const { data: updated, error } = await manager
      .from("menu_items")
      .update({ price: newPrice })
      .eq("id", item.id)
      .select("price")
      .single();
    expect(error).toBeNull();
    expect(updated?.price).toBe(newPrice);

    const after = { data: await linePrices() };
    const afterById = new Map(after.data!.map((l) => [l.id, l.unit_price]));
    for (const line of before.data!) expect(afterById.get(line.id)).toBe(line.unit_price);

    const invoiceAfter = await manager
      .from("invoices")
      .select("total, snapshot")
      .eq("id", invoiceBefore.data!.id)
      .single();
    expect(invoiceAfter.data).toEqual({
      total: invoiceBefore.data!.total,
      snapshot: invoiceBefore.data!.snapshot,
    });
  });

  it("are recorded in the audit log with the old and new price", async () => {
    const { data } = await manager
      .from("audit_logs")
      .select("action, metadata")
      .eq("entity_id", item.id)
      .eq("action", "menu_items.update")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    expect(data?.metadata).toMatchObject({
      changes: { price: { from: item.price, to: item.price + 5000 } },
    });
  });
});

describe("menu authorization (direct API, not the UI)", () => {
  it("cashier, waiter and kitchen cannot change prices or availability", async () => {
    for (const client of [cashier, waiter, kitchen]) {
      const { data, error } = await client
        .from("menu_items")
        .update({ price: 1, is_available: false })
        .eq("id", item.id)
        .select("id");
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
    const { data } = await manager
      .from("menu_items")
      .select("price, is_available")
      .eq("id", item.id)
      .single();
    expect(data?.price).not.toBe(1);
  });

  it("non-managers cannot create items or categories", async () => {
    for (const client of [cashier, waiter, kitchen]) {
      const category = await client
        .from("menu_categories")
        .insert({ restaurant_id: URBAN_KITCHEN_ID, name: "Blocked" });
      expect(category.error?.code).toBe("42501");
      const created = await client.from("menu_items").insert({
        restaurant_id: URBAN_KITCHEN_ID,
        category_id: item.category_id,
        name: "Blocked item",
        price: 100,
      });
      expect(created.error?.code).toBe("42501");
    }
  });

  it("other restaurants cannot read or modify this menu", async () => {
    const read = await coastalOwner
      .from("menu_items")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID);
    expect(read.data).toEqual([]);
    const update = await coastalOwner
      .from("menu_items")
      .update({ price: 1 })
      .eq("id", item.id)
      .select("id");
    expect(update.data).toEqual([]);
    const insert = await coastalOwner.from("menu_items").insert({
      restaurant_id: URBAN_KITCHEN_ID,
      category_id: item.category_id,
      name: "Injected",
      price: 100,
    });
    expect(insert.error?.code).toBe("42501");
  });

  it("items cannot be moved to another restaurant", async () => {
    const { error } = await manager
      .from("menu_items")
      .update({ restaurant_id: SPICE_ROUTE_ID })
      .eq("id", item.id);
    expect(error?.code).toBe("42501");
  });

  it("only safe image locations can be stored", async () => {
    const { error } = await manager
      .from("menu_items")
      .update({ image_url: "https://evil.example.com/tracker.jpg" })
      .eq("id", item.id);
    expect(error?.code).toBe("23514");
  });
});

describe("menu image storage", () => {
  it("managers can upload into and delete from their own restaurant folder", async () => {
    const path = `${URBAN_KITCHEN_ID}/qa-${Date.now()}.png`;
    const { error } = await manager.storage
      .from("menu-images")
      .upload(path, PNG, { contentType: "image/png" });
    expect(error).toBeNull();
    uploaded.push(path);

    const removed = await manager.storage.from("menu-images").remove([path]);
    expect(removed.error).toBeNull();
    expect(removed.data?.map((o) => o.name)).toEqual([path]);
    uploaded.pop();
  });

  it("staff of other roles cannot delete menu images", async () => {
    const path = `${URBAN_KITCHEN_ID}/qa-keep-${Date.now()}.png`;
    await manager.storage.from("menu-images").upload(path, PNG, { contentType: "image/png" });
    uploaded.push(path);
    const attempt = await waiter.storage.from("menu-images").remove([path]);
    expect(attempt.data ?? []).toEqual([]);
    const stillThere = await manager.storage
      .from("menu-images")
      .list(URBAN_KITCHEN_ID, { search: "qa-keep" });
    expect(stillThere.data?.map((o) => `${URBAN_KITCHEN_ID}/${o.name}`)).toContain(path);
  });

  it("rejects uploads by other roles, into other restaurants, or outside a restaurant folder", async () => {
    const attempts: [Client, string][] = [
      [waiter, `${URBAN_KITCHEN_ID}/qa-waiter-${Date.now()}.png`],
      [kitchen, `${URBAN_KITCHEN_ID}/qa-kitchen-${Date.now()}.png`],
      [manager, `${SPICE_ROUTE_ID}/qa-cross-${Date.now()}.png`],
      [manager, `not-a-restaurant/qa-${Date.now()}.png`],
    ];
    for (const [client, path] of attempts) {
      const { error } = await client.storage
        .from("menu-images")
        .upload(path, PNG, { contentType: "image/png" });
      expect(error, path).not.toBeNull();
    }
  });

  it("rejects non-image content types", async () => {
    const { error } = await manager.storage
      .from("menu-images")
      .upload(`${URBAN_KITCHEN_ID}/qa-${Date.now()}.png`, new TextEncoder().encode("<svg/>"), {
        contentType: "image/svg+xml",
      });
    expect(error).not.toBeNull();
  });
});
