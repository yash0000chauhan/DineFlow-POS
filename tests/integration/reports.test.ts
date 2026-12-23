import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type SalesReport, salesReportSchema } from "@/features/reports/report-schema";
import { localDate } from "@/features/reports/schemas";
import { calculateBill } from "@/lib/money";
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

let manager: Client;
let cashier: Client;
let kitchen: Client;
let coastalOwner: Client;
let qaOwner: Client;
let qaCashier: Client;
let fx: QaFixtures;

async function report(client: Client, restaurantId: string, from: string, to: string) {
  const { data, error } = await client.rpc("sales_report", {
    p_restaurant_id: restaurantId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return salesReportSchema.parse(data);
}

beforeAll(async () => {
  [manager, cashier, kitchen, coastalOwner, qaOwner, qaCashier] = await Promise.all([
    signedInClient("urbanManager"),
    signedInClient("urbanCashier"),
    signedInClient("urbanKitchen"),
    signedInClient("coastalOwner"),
    signedInClient("onboarding"),
    signedInClient("qaCashier"),
  ]);
  fx = await ensureQaFixtures(qaOwner);
});

afterAll(async () => {
  await cancelOpenQaOrders(qaOwner, fx.restaurantId);
  await serveQaTickets(qaOwner, fx.restaurantId);
  await Promise.all(
    [manager, cashier, kitchen, coastalOwner, qaOwner, qaCashier].map((c) =>
      c.auth.signOut({ scope: "local" }),
    ),
  );
});

describe("sales_report matches the raw invoices and payments", () => {
  let r: SalesReport;
  let invoices: {
    id: string;
    order_id: string;
    subtotal: number;
    discount: number;
    service_charge: number;
    tax: number;
    total: number;
    snapshot: unknown;
  }[];

  beforeAll(async () => {
    // A fixed window of the seeded Urban Kitchen history.
    r = await report(manager, URBAN_KITCHEN_ID, "2026-11-24", "2026-12-23");
    const rows = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await manager
        .from("invoices")
        .select("id, order_id, subtotal, discount, service_charge, tax, total, snapshot")
        .eq("restaurant_id", URBAN_KITCHEN_ID)
        .eq("status", "issued")
        .gte("issued_at", r.range.start)
        .lt("issued_at", r.range.end)
        .range(offset, offset + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    invoices = rows;
    expect(invoices.length).toBeGreaterThan(100);
  });

  it("sums invoice amounts and payments exactly", async () => {
    const sum = (key: "subtotal" | "discount" | "service_charge" | "tax" | "total") =>
      invoices.reduce((s, i) => s + i[key], 0);
    expect(r.summary).toMatchObject({
      invoice_count: invoices.length,
      gross_sales: sum("subtotal"),
      discounts: sum("discount"),
      net_sales: sum("subtotal") - sum("discount"),
      service_charge: sum("service_charge"),
      tax: sum("tax"),
      total_billed: sum("total"),
      average_bill: Math.round(sum("total") / invoices.length),
    });
    expect(r.summary.net_sales + r.summary.service_charge + r.summary.tax).toBe(
      r.summary.total_billed,
    );

    const ids = invoices.map((i) => i.id);
    const payments: { method: string; amount: number; invoice_id: string }[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await manager
        .from("payments")
        .select("method, amount, invoice_id")
        .in("invoice_id", ids.slice(i, i + 200));
      payments.push(...data!);
    }
    expect(r.summary.collected).toBe(payments.reduce((s, p) => s + p.amount, 0));
    expect(r.summary.collected).toBe(r.summary.total_billed);
    for (const m of r.payment_methods) {
      const own = payments.filter((p) => p.method === m.method);
      expect(m.amount).toBe(own.reduce((s, p) => s + p.amount, 0));
      expect(m.payments).toBe(own.length);
    }
    // Split payments: more payment rows than invoices, but revenue is counted once.
    expect(payments.length).toBeGreaterThan(invoices.length);
    expect(r.payment_methods.reduce((s, m) => s + m.amount, 0)).toBe(r.summary.total_billed);
  });

  it("breaks totals down by order type, day and item", async () => {
    expect(r.order_types.reduce((s, t) => s + t.total, 0)).toBe(r.summary.total_billed);
    expect(r.order_types.reduce((s, t) => s + t.invoices, 0)).toBe(r.summary.invoice_count);
    expect(r.trend).toHaveLength(30);
    expect(r.trend.reduce((s, t) => s + t.total, 0)).toBe(r.summary.total_billed);
    expect(r.trend.reduce((s, t) => s + t.invoices, 0)).toBe(r.summary.invoice_count);

    const items = new Map<string, { quantity: number; revenue: number }>();
    for (const inv of invoices) {
      for (const line of (
        inv.snapshot as { lines: { name: string; quantity: number; line_total: number }[] }
      ).lines) {
        const cur = items.get(line.name) ?? { quantity: 0, revenue: 0 };
        items.set(line.name, {
          quantity: cur.quantity + line.quantity,
          revenue: cur.revenue + line.line_total,
        });
      }
    }
    expect(r.top_items.length).toBe(10);
    for (const item of r.top_items)
      expect(items.get(item.name)).toEqual({ quantity: item.quantity, revenue: item.revenue });
    const maxQuantity = Math.max(...[...items.values()].map((i) => i.quantity));
    expect(r.top_items[0]!.quantity).toBe(maxQuantity);
  });

  it("returns an empty but well-formed report for a range without sales", async () => {
    const empty = await report(manager, URBAN_KITCHEN_ID, "2020-01-01", "2020-01-01");
    expect(empty.summary).toMatchObject({
      invoice_count: 0,
      total_billed: 0,
      collected: 0,
      average_bill: 0,
    });
    expect(empty.range.bucket).toBe("hour");
    expect(empty.trend).toHaveLength(24);
    expect(empty.payment_methods).toEqual([]);
  });
});

describe("worked example and split payments in the QA restaurant", () => {
  it("₹1000 with 10% discount and 5% tax is ₹945; ₹1000 cash returns ₹55; reports count it once", async () => {
    const today = localDate(new Date(), "Asia/Kolkata");
    const before = await report(qaOwner, fx.restaurantId, today, today);

    const order = async () => {
      const { data, error } = await qaOwner.rpc("save_order", {
        p_restaurant_id: fx.restaurantId,
        p_client_request_id: crypto.randomUUID(),
        p_type: "takeaway",
        p_lines: [{ menu_item_id: fx.thaliId, quantity: 4 }],
        p_action: "send",
      });
      if (error) throw error;
      return (data as { order_id: string }).order_id;
    };

    const expected = calculateBill({
      lines: [{ unitPrice: 25000, quantity: 4 }],
      taxRateBps: 500,
      discount: { type: "percent", bps: 1000 },
    });
    expect(expected).toMatchObject({
      subtotal: 100000,
      discount: 10000,
      taxableAmount: 90000,
      tax: 4500,
      total: 94500,
    });

    const cash = await qaCashier.rpc("settle_order", {
      p_order_id: await order(),
      p_client_request_id: crypto.randomUUID(),
      p_discount: { type: "percent", bps: 1000 },
      p_discount_reason: "Worked example",
      p_payments: [{ method: "cash", amount: 94500, tendered: 100000 }],
    });
    expect(cash.error).toBeNull();
    expect(cash.data).toMatchObject({ total: 94500, change: 5500 });

    const split = await qaCashier.rpc("settle_order", {
      p_order_id: await order(),
      p_client_request_id: crypto.randomUUID(),
      p_payments: [
        { method: "cash", amount: 50000 },
        { method: "upi", amount: 55000 },
      ],
    });
    expect(split.error).toBeNull();
    expect(split.data).toMatchObject({ total: 105000 });

    const after = await report(qaOwner, fx.restaurantId, today, today);
    const delta = (key: keyof SalesReport["summary"]) => after.summary[key] - before.summary[key];
    expect(delta("invoice_count")).toBe(2);
    expect(delta("gross_sales")).toBe(200000);
    expect(delta("discounts")).toBe(10000);
    expect(delta("net_sales")).toBe(190000);
    expect(delta("tax")).toBe(4500 + 5000);
    expect(delta("total_billed")).toBe(94500 + 105000);
    expect(delta("collected")).toBe(94500 + 105000);
    const method = (rep: SalesReport, m: string) =>
      rep.payment_methods.find((p) => p.method === m)?.amount ?? 0;
    expect(method(after, "cash") - method(before, "cash")).toBe(94500 + 50000);
    expect(method(after, "upi") - method(before, "upi")).toBe(55000);
  });
});

describe("sales_report authorization", () => {
  it("is limited to owners and managers of the restaurant and validates the range", async () => {
    for (const client of [cashier, kitchen, coastalOwner]) {
      const { error } = await client.rpc("sales_report", {
        p_restaurant_id: URBAN_KITCHEN_ID,
        p_from: "2026-12-01",
        p_to: "2026-12-23",
      });
      expect(error?.code).toBe("42501");
    }
    const reversed = await manager.rpc("sales_report", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_from: "2026-12-23",
      p_to: "2026-12-01",
    });
    expect(reversed.error?.message).toBe("invalid_range");
    const tooLong = await manager.rpc("sales_report", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_from: "2024-01-01",
      p_to: "2026-12-01",
    });
    expect(tooLong.error?.message).toBe("invalid_range");
  });
});
