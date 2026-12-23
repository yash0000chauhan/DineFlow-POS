import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

import {
  COASTAL_CURRY_ID,
  DEMO_ACCOUNTS,
  type DemoAccount,
  demoPassword,
  SPICE_ROUTE_ID,
} from "../fixtures/demo";

type Client = SupabaseClient<Database>;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

function newClient(): Client {
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signedIn(account: DemoAccount): Promise<Client> {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({
    email: DEMO_ACCOUNTS[account],
    password: demoPassword(account),
  });
  if (error) throw new Error(`Sign-in failed for ${account}: ${error.message}`);
  return client;
}

const clients = {} as Record<
  "anon" | "owner" | "manager" | "cashier" | "waiter" | "kitchen" | "coastalOwner",
  Client
>;
let originalFooter: string | null = null;

beforeAll(async () => {
  clients.anon = newClient();
  for (const account of [
    "owner",
    "manager",
    "cashier",
    "waiter",
    "kitchen",
    "coastalOwner",
  ] as const) {
    clients[account] = await signedIn(account);
  }
  const { data, error } = await clients.owner
    .from("restaurants")
    .select("receipt_footer")
    .eq("id", SPICE_ROUTE_ID)
    .single();
  if (error) throw error;
  originalFooter = data.receipt_footer;
});

afterAll(async () => {
  await clients.owner
    .from("restaurants")
    .update({ receipt_footer: originalFooter })
    .eq("id", SPICE_ROUTE_ID);
  await Promise.all(
    Object.entries(clients)
      .filter(([name]) => name !== "anon")
      .map(([, client]) => client.auth.signOut({ scope: "local" })),
  );
});

describe("anonymous access", () => {
  it("cannot read any tenant table", async () => {
    for (const table of [
      "restaurants",
      "menu_items",
      "restaurant_members",
      "profiles",
      "audit_logs",
    ] as const) {
      const { data, error } = await clients.anon.from(table).select("*").limit(1);
      expect(error !== null || (data ?? []).length === 0, `${table} leaked to anon`).toBe(true);
    }
  });

  it("cannot call onboarding RPCs", async () => {
    const { error } = await clients.anon.rpc("create_restaurant", { p_name: "Should Fail" });
    expect(error).not.toBeNull();
  });
});

describe("cross-restaurant isolation", () => {
  it("each owner sees only their own restaurant", async () => {
    const a = await clients.owner.from("restaurants").select("id");
    const b = await clients.coastalOwner.from("restaurants").select("id");
    expect(a.data?.map((r) => r.id)).toEqual([SPICE_ROUTE_ID]);
    expect(b.data?.map((r) => r.id)).toEqual([COASTAL_CURRY_ID]);
  });

  it("menu, tables, customers and inventory never include another tenant's rows", async () => {
    for (const table of [
      "menu_items",
      "menu_categories",
      "dining_tables",
      "customers",
      "inventory_items",
    ] as const) {
      const { data, error } = await clients.owner.from(table).select("restaurant_id");
      expect(error).toBeNull();
      expect(data!.length).toBeGreaterThan(0);
      expect(
        data!.every((row) => row.restaurant_id === SPICE_ROUTE_ID),
        table,
      ).toBe(true);
    }
    const coastal = await clients.coastalOwner.from("menu_items").select("restaurant_id");
    expect(coastal.data!.every((row) => row.restaurant_id === COASTAL_CURRY_ID)).toBe(true);
  });

  it("filtering by another tenant's id returns nothing", async () => {
    const { data } = await clients.owner
      .from("menu_items")
      .select("id")
      .eq("restaurant_id", COASTAL_CURRY_ID);
    expect(data).toEqual([]);
  });

  it("cannot update another restaurant's settings", async () => {
    const { data, error } = await clients.owner
      .from("restaurants")
      .update({ receipt_footer: "hijacked" })
      .eq("id", COASTAL_CURRY_ID)
      .select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const check = await clients.coastalOwner.from("restaurants").select("receipt_footer").single();
    expect(check.data?.receipt_footer).not.toBe("hijacked");
  });

  it("cannot insert rows into another restaurant", async () => {
    const { error } = await clients.owner
      .from("menu_categories")
      .insert({ restaurant_id: COASTAL_CURRY_ID, name: "Injected" });
    expect(error?.code).toBe("42501");
  });

  it("cannot attach an item to another restaurant's category (composite foreign key)", async () => {
    const coastalCategory = await clients.coastalOwner
      .from("menu_categories")
      .select("id")
      .limit(1)
      .single();
    const { error } = await clients.owner.from("menu_items").insert({
      restaurant_id: SPICE_ROUTE_ID,
      category_id: coastalCategory.data!.id,
      name: "Cross-tenant item",
      price: 1000,
    });
    expect(error?.code).toBe("23503");
  });

  it("cannot read profiles of people outside the restaurant", async () => {
    const { data } = await clients.owner.from("profiles").select("email");
    const emails = data!.map((p) => p.email);
    expect(emails).toContain(DEMO_ACCOUNTS.manager);
    expect(emails).not.toContain(DEMO_ACCOUNTS.coastalOwner);
  });
});

describe("role-based authorization", () => {
  it("owners and managers can update settings", async () => {
    for (const account of ["owner", "manager"] as const) {
      const footer = `Integration test ${account} ${Date.now()}`;
      const { data, error } = await clients[account]
        .from("restaurants")
        .update({ receipt_footer: footer })
        .eq("id", SPICE_ROUTE_ID)
        .select("receipt_footer")
        .single();
      expect(error).toBeNull();
      expect(data?.receipt_footer).toBe(footer);
    }
  });

  it("cashier, waiter and kitchen cannot update settings", async () => {
    for (const account of ["cashier", "waiter", "kitchen"] as const) {
      const { data, error } = await clients[account]
        .from("restaurants")
        .update({ receipt_footer: `blocked ${account}` })
        .eq("id", SPICE_ROUTE_ID)
        .select("id");
      expect(error).toBeNull();
      expect(data, account).toEqual([]);
    }
  });

  it("non-managers cannot create menu categories", async () => {
    for (const account of ["cashier", "waiter", "kitchen"] as const) {
      const { error } = await clients[account]
        .from("menu_categories")
        .insert({ restaurant_id: SPICE_ROUTE_ID, name: `Blocked ${account}` });
      expect(error?.code, account).toBe("42501");
    }
  });

  it("ownership and identity columns are not client-writable", async () => {
    const { error } = await clients.owner
      .from("restaurants")
      .update({ created_by: null })
      .eq("id", SPICE_ROUTE_ID);
    expect(error?.code).toBe("42501");
  });

  it("owners cannot change their own membership", async () => {
    const { data: me } = await clients.owner.auth.getUser();
    const { data } = await clients.owner
      .from("restaurant_members")
      .update({ role: "kitchen" })
      .eq("user_id", me.user!.id)
      .select("id");
    expect(data).toEqual([]);
  });

  it("invoices and payments cannot be written directly, even by owners", async () => {
    const invoice = await clients.owner.from("invoices").insert({
      restaurant_id: SPICE_ROUTE_ID,
      order_id: "00000000-0000-4000-8000-000000000000",
      invoice_number: "X-1",
      sequence: 1,
      subtotal: 0,
      total: 0,
      tax_rate_bps: 0,
      service_charge_bps: 0,
      snapshot: {},
    });
    expect(invoice.error?.code).toBe("42501");
    const counters = await clients.owner.from("counters").select("*");
    expect(counters.data).toEqual([]);
  });

  it("audit log records settings changes and is hidden from non-managers", async () => {
    const ownerView = await clients.owner
      .from("audit_logs")
      .select("action, entity_type, actor_id")
      .eq("restaurant_id", SPICE_ROUTE_ID)
      .eq("action", "restaurants.update")
      .order("created_at", { ascending: false })
      .limit(1);
    expect(ownerView.data?.[0]?.entity_type).toBe("restaurants");
    expect(ownerView.data?.[0]?.actor_id).not.toBeNull();

    const cashierView = await clients.cashier.from("audit_logs").select("id").limit(1);
    expect(cashierView.data).toEqual([]);
  });
});
