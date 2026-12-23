import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { calculateBill } from "@/lib/money";
import type { Database, Json } from "@/types/database";

import { URBAN_KITCHEN_ID } from "../fixtures/demo";
import {
  cancelOpenQaOrders,
  ensureQaFixtures,
  type QaFixtures,
  serveQaTickets,
} from "../fixtures/qa-restaurant";
import { signedInClient } from "../fixtures/supabase";

type Client = SupabaseClient<Database>;
type Payment = { method: string; amount: number; tendered?: number; reference?: string };
type SettleResult = {
  invoice_id: string;
  invoice_number: string;
  order_id: string;
  total: number;
  change: number;
  duplicate: boolean;
};

let owner: Client;
let cashier: Client;
let kitchen: Client;
let urbanWaiter: Client;
let coastalOwner: Client;
let fx: QaFixtures;

async function newOrder(
  opts: { type?: "takeaway" | "dine_in"; table?: string; dosa?: number; coffee?: number } = {},
) {
  const lines = [
    { menu_item_id: fx.dosaId, quantity: opts.dosa ?? 2, notes: "Less oil" },
    ...(opts.coffee === 0 ? [] : [{ menu_item_id: fx.coffeeId, quantity: opts.coffee ?? 1 }]),
  ];
  const { data, error } = await owner.rpc("save_order", {
    p_restaurant_id: fx.restaurantId,
    p_client_request_id: crypto.randomUUID(),
    p_type: opts.type ?? "takeaway",
    p_table_id: opts.table,
    p_lines: lines,
    p_action: "send",
  });
  if (error) throw error;
  return (data as { order_id: string; order_number: number }).order_id;
}

async function settle(
  client: Client,
  orderId: string,
  opts: {
    discount?: Json | null;
    reason?: string;
    payments?: Payment[];
    requestId?: string;
  } = {},
) {
  const { data, error } = await client.rpc("settle_order", {
    p_order_id: orderId,
    p_client_request_id: opts.requestId ?? crypto.randomUUID(),
    p_discount: opts.discount ?? undefined,
    p_discount_reason: opts.reason,
    p_payments: (opts.payments ?? []) as Json,
  });
  return { data: data as SettleResult | null, error };
}

async function orderStatus(orderId: string) {
  const { data } = await owner
    .from("orders")
    .select("status, closed_at")
    .eq("id", orderId)
    .single();
  return data!;
}

async function invoicesFor(orderId: string) {
  const { data } = await owner.from("invoices").select("*").eq("order_id", orderId);
  return data ?? [];
}

async function maxSequence() {
  const { data } = await owner
    .from("invoices")
    .select("sequence")
    .eq("restaurant_id", fx.restaurantId)
    .order("sequence", { ascending: false })
    .limit(1);
  return data?.[0]?.sequence ?? 0;
}

const SUBTOTAL = 2 * 12000 + 6000; // default order: 2 × QA Masala Dosa + 1 × QA Filter Coffee
const LINES = [
  { unitPrice: 12000, quantity: 2 },
  { unitPrice: 6000, quantity: 1 },
];

beforeAll(async () => {
  [owner, cashier, kitchen, urbanWaiter, coastalOwner] = await Promise.all([
    signedInClient("onboarding"),
    signedInClient("qaCashier"),
    signedInClient("qaKitchen"),
    signedInClient("urbanWaiter"),
    signedInClient("coastalOwner"),
  ]);
  fx = await ensureQaFixtures(owner);
  const { data: rest } = await owner
    .from("restaurants")
    .select("tax_rate_bps, service_charge_bps")
    .eq("id", fx.restaurantId)
    .single();
  expect(rest).toEqual({ tax_rate_bps: 500, service_charge_bps: 0 });
});

beforeEach(async () => {
  await cancelOpenQaOrders(owner, fx.restaurantId);
});

afterAll(async () => {
  await cancelOpenQaOrders(owner, fx.restaurantId);
  await serveQaTickets(owner, fx.restaurantId);
  await Promise.all(
    [owner, cashier, kitchen, urbanWaiter, coastalOwner].map((c) =>
      c.auth.signOut({ scope: "local" }),
    ),
  );
});

describe("settlement", () => {
  it("settles a takeaway order with a percent discount and cash change", async () => {
    const orderId = await newOrder();
    const before = await maxSequence();
    const expected = calculateBill({
      lines: LINES,
      taxRateBps: 500,
      discount: { type: "percent", bps: 1000 },
    });
    expect(expected).toMatchObject({ subtotal: 30000, discount: 3000, tax: 1350, total: 28350 });

    const { data, error } = await settle(cashier, orderId, {
      discount: { type: "percent", bps: 1000 },
      reason: "Regular guest",
      payments: [{ method: "cash", amount: 28350, tendered: 30000 }],
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ total: 28350, change: 1650, duplicate: false });
    expect(data!.invoice_number).toBe(`INV-${String(before + 1).padStart(6, "0")}`);

    const [invoice] = await invoicesFor(orderId);
    expect(invoice).toMatchObject({
      subtotal: 30000,
      discount: 3000,
      service_charge: 0,
      tax: 1350,
      total: 28350,
      tax_rate_bps: 500,
      status: "issued",
      sequence: before + 1,
    });
    const snapshot = invoice!.snapshot as {
      lines: { name: string; quantity: number; unit_price: number; line_total: number }[];
      discount: { type: string; bps: number; reason: string };
      cashier: string;
      restaurant: { name: string };
      order: { type: string };
    };
    expect(
      snapshot.lines
        .map((l) => [l.name, l.quantity, l.unit_price, l.line_total])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual([
      ["QA Filter Coffee", 1, 6000, 6000],
      ["QA Masala Dosa", 2, 12000, 24000],
    ]);
    expect(snapshot.discount).toEqual({ type: "percent", bps: 1000, reason: "Regular guest" });
    expect(snapshot.cashier).toBe("QA Cashier");
    expect(snapshot.restaurant.name).toBe("QA Onboarding Kitchen");
    expect(snapshot.order.type).toBe("takeaway");

    const { data: payments } = await owner
      .from("payments")
      .select("method, amount, tendered, reference")
      .eq("invoice_id", invoice!.id);
    expect(payments).toEqual([{ method: "cash", amount: 28350, tendered: 30000, reference: null }]);
    expect(await orderStatus(orderId)).toMatchObject({ status: "paid" });

    const { data: audit } = await owner
      .from("audit_logs")
      .select("action, metadata")
      .eq("entity_id", invoice!.id);
    expect(audit).toEqual([
      expect.objectContaining({
        action: "invoices.issue",
        metadata: expect.objectContaining({ discount: 3000, total: 28350 }),
      }),
    ]);
  });

  it("settles a dine-in order with a split UPI + card payment and frees the table", async () => {
    const table = fx.tableIds[1]!;
    const orderId = await newOrder({ type: "dine_in", table });
    const { data: occupied } = await owner
      .from("dining_tables")
      .select("status")
      .eq("id", table)
      .single();
    expect(occupied!.status).toBe("occupied");

    const { error } = await settle(cashier, orderId, {
      payments: [
        { method: "upi", amount: 20000, reference: "UTR123456789012" },
        { method: "card", amount: 11500, reference: "APPR 4821" },
      ],
    });
    expect(error).toBeNull();
    const [invoice] = await invoicesFor(orderId);
    expect(invoice).toMatchObject({ subtotal: 30000, discount: 0, tax: 1500, total: 31500 });
    const { data: payments } = await owner
      .from("payments")
      .select("method, amount, tendered, reference")
      .eq("invoice_id", invoice!.id)
      .order("method");
    expect(payments).toEqual([
      { method: "card", amount: 11500, tendered: null, reference: "APPR 4821" },
      { method: "upi", amount: 20000, tendered: null, reference: "UTR123456789012" },
    ]);
    const { data: freed } = await owner
      .from("dining_tables")
      .select("status")
      .eq("id", table)
      .single();
    expect(freed!.status).toBe("available");
  });

  it("matches the TypeScript calculation for flat, maximum and service-charge cases", async () => {
    const cases = [
      { discount: { type: "flat" as const, amount: 3333 }, pay: true },
      { discount: { type: "percent" as const, bps: 1250 }, pay: true },
      { discount: { type: "percent" as const, bps: 10_000 }, pay: false },
      { discount: { type: "flat" as const, amount: SUBTOTAL }, pay: false },
    ];
    for (const c of cases) {
      const orderId = await newOrder();
      const expected = calculateBill({ lines: LINES, taxRateBps: 500, discount: c.discount });
      const dbDiscount =
        c.discount.type === "flat"
          ? { type: "flat", amount: c.discount.amount }
          : { type: "percent", bps: c.discount.bps };
      const { data, error } = await settle(cashier, orderId, {
        discount: dbDiscount,
        reason: "Parity check",
        payments: c.pay ? [{ method: "upi", amount: expected.total }] : [],
      });
      expect(error).toBeNull();
      expect(data!.total).toBe(expected.total);
      const [invoice] = await invoicesFor(orderId);
      expect([invoice!.discount, invoice!.tax, invoice!.total]).toEqual([
        expected.discount,
        expected.tax,
        expected.total,
      ]);
    }

    // Service charge and a different tax rate, restored afterwards.
    const { error: setError } = await owner
      .from("restaurants")
      .update({ tax_rate_bps: 1800, service_charge_bps: 1000 })
      .eq("id", fx.restaurantId);
    expect(setError).toBeNull();
    try {
      const orderId = await newOrder({ dosa: 3, coffee: 1 });
      const expected = calculateBill({
        lines: [
          { unitPrice: 12000, quantity: 3 },
          { unitPrice: 6000, quantity: 1 },
        ],
        taxRateBps: 1800,
        serviceChargeBps: 1000,
        discount: { type: "percent", bps: 333 },
      });
      const { data, error } = await settle(cashier, orderId, {
        discount: { type: "percent", bps: 333 },
        reason: "Parity check",
        payments: [{ method: "card", amount: expected.total }],
      });
      expect(error).toBeNull();
      const [invoice] = await invoicesFor(orderId);
      expect(invoice).toMatchObject({
        subtotal: expected.subtotal,
        discount: expected.discount,
        service_charge: expected.serviceCharge,
        tax: expected.tax,
        total: expected.total,
        tax_rate_bps: 1800,
        service_charge_bps: 1000,
      });
      expect(data!.total).toBe(expected.total);
    } finally {
      await owner
        .from("restaurants")
        .update({ tax_rate_bps: 500, service_charge_bps: 0 })
        .eq("id", fx.restaurantId);
    }
  });
});

describe("validation and rollback", () => {
  it("rejects invalid input without issuing an invoice or consuming a number", async () => {
    const orderId = await newOrder();
    const before = await maxSequence();
    const total = 31500;
    const rejected: [Parameters<typeof settle>[2], string][] = [
      [{ discount: { type: "percent", bps: 10_001 }, reason: "x".repeat(5) }, "invalid_discount"],
      [{ discount: { type: "percent", bps: 12.5 }, reason: "Valid" }, "invalid_discount"],
      [{ discount: { type: "flat", amount: -100 }, reason: "Valid" }, "invalid_discount"],
      [{ discount: { type: "bogus" }, reason: "Valid" }, "invalid_discount"],
      [
        { discount: { type: "flat", amount: SUBTOTAL + 1 }, reason: "Valid" },
        "discount_exceeds_subtotal",
      ],
      [{ discount: { type: "flat", amount: 500 } }, "discount_reason_required"],
      [{ payments: [] }, "payment_required"],
      [{ payments: [{ method: "cash", amount: total, tendered: total - 1 }] }, "insufficient_cash"],
      [{ payments: [{ method: "upi", amount: total - 1 }] }, "payment_mismatch"],
      [{ payments: [{ method: "upi", amount: total + 1 }] }, "payment_mismatch"],
      [
        {
          payments: [
            { method: "upi", amount: 1000 },
            { method: "upi", amount: total - 1000 },
          ],
        },
        "duplicate_payment_method",
      ],
      [{ payments: [{ method: "other", amount: total }] }, "invalid_payment_method"],
      [{ payments: [{ method: "upi", amount: 0 }] }, "invalid_payment_amount"],
      [{ payments: [{ method: "upi", amount: -total }] }, "invalid_payment_amount"],
      [{ payments: [{ method: "upi", amount: 315.5 }] }, "invalid_payment_amount"],
      [{ payments: [{ method: "upi", amount: 1e15 }] }, "invalid_payment_amount"],
      [
        { payments: [{ method: "card", amount: total, reference: "4111111111111111" }] },
        "invalid_reference",
      ],
    ];
    for (const [opts, code] of rejected) {
      const { error } = await settle(cashier, orderId, opts);
      expect(error?.message, JSON.stringify(opts)).toBe(code);
    }
    expect(await invoicesFor(orderId)).toEqual([]);
    expect(await orderStatus(orderId)).toMatchObject({ status: "open", closed_at: null });

    const { error } = await settle(cashier, orderId, {
      payments: [{ method: "cash", amount: total }],
    });
    expect(error).toBeNull();
    const [invoice] = await invoicesFor(orderId);
    expect(invoice!.sequence).toBe(before + 1);
  });

  it("rejects orders with unsent items, cancelled orders and settled orders", async () => {
    const { data: saved } = await owner.rpc("save_order", {
      p_restaurant_id: fx.restaurantId,
      p_client_request_id: crypto.randomUUID(),
      p_type: "takeaway",
      p_lines: [{ menu_item_id: fx.dosaId, quantity: 1 }],
      p_action: "save",
    });
    const unsentId = (saved as { order_id: string }).order_id;
    expect((await settle(cashier, unsentId, { payments: [] })).error?.message).toBe("unsent_items");

    await owner.rpc("cancel_order", { p_order_id: unsentId, p_reason: "Guest left" });
    expect(
      (await settle(cashier, unsentId, { payments: [{ method: "cash", amount: 12600 }] })).error
        ?.message,
    ).toBe("order_cancelled");

    const paidId = await newOrder();
    expect(
      (await settle(cashier, paidId, { payments: [{ method: "cash", amount: 31500 }] })).error,
    ).toBeNull();
    expect(
      (await settle(cashier, paidId, { payments: [{ method: "cash", amount: 31500 }] })).error
        ?.message,
    ).toBe("order_settled");
    const edit = await owner.rpc("save_order", {
      p_restaurant_id: fx.restaurantId,
      p_order_id: paidId,
      p_client_request_id: crypto.randomUUID(),
      p_type: "takeaway",
      p_lines: [{ menu_item_id: fx.coffeeId, quantity: 1 }],
      p_action: "save",
    });
    expect(edit.error?.message).toBe("order_finalized");
    const cancel = await owner.rpc("cancel_order", { p_order_id: paidId, p_reason: "Too late" });
    expect(cancel.error?.message).toBe("order_finalized");
  });
});

describe("duplicate and concurrent settlement", () => {
  it("returns the same invoice when a request is retried", async () => {
    const orderId = await newOrder();
    const requestId = crypto.randomUUID();
    const payments = [{ method: "cash", amount: 31500, tendered: 50000 }];
    const first = await settle(cashier, orderId, { requestId, payments });
    const retry = await settle(cashier, orderId, { requestId, payments });
    expect(first.error).toBeNull();
    expect(retry.error).toBeNull();
    expect(retry.data).toMatchObject({
      invoice_id: first.data!.invoice_id,
      change: 18500,
      duplicate: true,
    });
    const invoices = await invoicesFor(orderId);
    expect(invoices).toHaveLength(1);
    const { count } = await owner
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", invoices[0]!.id);
    expect(count).toBe(1);

    const other = await newOrder();
    const reused = await settle(cashier, other, { requestId, payments });
    expect(reused.error?.message).toBe("request_reused");
  });

  it("settles exactly once under competing requests", async () => {
    const orderId = await newOrder();
    const payments = [{ method: "upi", amount: 31500 }];
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => settle(i % 2 ? owner : cashier, orderId, { payments })),
    );
    const succeeded = results.filter((r) => r.error === null);
    expect(succeeded).toHaveLength(1);
    expect(results.filter((r) => r.error).map((r) => r.error!.message)).toEqual(
      Array(4).fill("order_settled"),
    );
    const invoices = await invoicesFor(orderId);
    expect(invoices).toHaveLength(1);
    const { count } = await owner
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", invoices[0]!.id);
    expect(count).toBe(1);

    const second = await newOrder();
    const requestId = crypto.randomUUID();
    const same = await Promise.all(
      Array.from({ length: 3 }, () => settle(cashier, second, { requestId, payments })),
    );
    expect(same.every((r) => r.error === null)).toBe(true);
    expect(new Set(same.map((r) => r.data!.invoice_id)).size).toBe(1);
    expect(await invoicesFor(second)).toHaveLength(1);
  });
});

describe("immutability", () => {
  it("keeps issued invoices and payments unchanged", async () => {
    const orderId = await newOrder();
    await settle(cashier, orderId, { payments: [{ method: "card", amount: 31500 }] });
    const [invoice] = await invoicesFor(orderId);

    const update = await owner.from("invoices").update({ total: 1 }).eq("id", invoice!.id).select();
    expect(update.error?.code ?? (update.data?.length === 0 ? "no-rows" : "updated")).not.toBe(
      "updated",
    );
    const del = await owner.from("payments").delete().eq("invoice_id", invoice!.id).select();
    expect(del.error?.code ?? (del.data?.length === 0 ? "no-rows" : "deleted")).not.toBe("deleted");

    // A later menu price change does not touch the invoice.
    await owner.from("menu_items").update({ price: 99900 }).eq("id", fx.dosaId);
    try {
      const [after] = await invoicesFor(orderId);
      expect(after!.total).toBe(31500);
      expect(after!.snapshot).toEqual(invoice!.snapshot);
    } finally {
      await owner.from("menu_items").update({ price: 12000 }).eq("id", fx.dosaId);
    }
  });
});

describe("authorization", () => {
  it("only billing roles of the same restaurant can settle", async () => {
    const orderId = await newOrder();
    const payments = [{ method: "cash", amount: 31500 }];
    expect((await settle(kitchen, orderId, { payments })).error?.message).toBe("forbidden");
    expect((await settle(coastalOwner, orderId, { payments })).error?.message).toBe(
      "order_not_found",
    );

    const { data: urbanOpen } = await urbanWaiter
      .from("orders")
      .select("id")
      .eq("restaurant_id", URBAN_KITCHEN_ID)
      .eq("status", "open")
      .limit(1)
      .single();
    expect((await settle(urbanWaiter, urbanOpen!.id, { payments })).error?.message).toBe(
      "forbidden",
    );
    expect(await orderStatus(orderId)).toMatchObject({ status: "open" });
  });

  it("hides invoices and payments from kitchen, waiters and other restaurants", async () => {
    const orderId = await newOrder();
    await settle(cashier, orderId, { payments: [{ method: "upi", amount: 31500 }] });
    const [invoice] = await invoicesFor(orderId);

    for (const client of [kitchen, coastalOwner]) {
      const { data: inv } = await client.from("invoices").select("id").eq("id", invoice!.id);
      expect(inv).toEqual([]);
      const { data: pay } = await client
        .from("payments")
        .select("id")
        .eq("invoice_id", invoice!.id);
      expect(pay).toEqual([]);
    }
    const { data: waiterInvoices } = await urbanWaiter.from("invoices").select("id").limit(1);
    expect(waiterInvoices).toEqual([]);
    const { data: cashierView } = await cashier.from("invoices").select("id").eq("id", invoice!.id);
    expect(cashierView).toHaveLength(1);

    const { data: metrics } = await kitchen.rpc("dashboard_metrics", {
      p_restaurant_id: fx.restaurantId,
      p_range: "today",
    });
    const m = metrics as { can_view_finance: boolean; summary: { revenue: number | null } };
    expect(m.can_view_finance).toBe(false);
    expect(m.summary.revenue).toBeNull();
  });
});

describe("dashboard reconciliation", () => {
  it("counts a split settlement once in revenue and splits it by method", async () => {
    const metrics = async () => {
      const { data } = await owner.rpc("dashboard_metrics", {
        p_restaurant_id: fx.restaurantId,
        p_range: "today",
      });
      return data as {
        summary: { revenue: number; invoice_count: number; completed_orders: number };
        payment_methods: { method: string; amount: number }[];
      };
    };
    const byMethod = (m: Awaited<ReturnType<typeof metrics>>, method: string) =>
      m.payment_methods.find((p) => p.method === method)?.amount ?? 0;

    const before = await metrics();
    const orderId = await newOrder();
    await settle(cashier, orderId, {
      payments: [
        { method: "cash", amount: 11500, tendered: 20000 },
        { method: "upi", amount: 20000 },
      ],
    });
    const after = await metrics();
    expect(after.summary.revenue - before.summary.revenue).toBe(31500);
    expect(after.summary.invoice_count - before.summary.invoice_count).toBe(1);
    expect(after.summary.completed_orders - before.summary.completed_orders).toBe(1);
    expect(byMethod(after, "cash") - byMethod(before, "cash")).toBe(11500);
    expect(byMethod(after, "upi") - byMethod(before, "upi")).toBe(20000);
  });
});

describe("kitchen tickets", () => {
  async function ticket(orderId: string) {
    const { data } = await kitchen
      .from("order_items")
      .select("kitchen_status, kot_number, ready_at, served_at")
      .eq("order_id", orderId);
    return data!;
  }

  it("moves a ticket forward one step at a time, also after payment", async () => {
    const orderId = await newOrder();
    const kot = (await ticket(orderId))[0]!.kot_number!;
    const move = (client: Client, status: "preparing" | "ready" | "served" | "pending") =>
      client.rpc("set_ticket_status", { p_order_id: orderId, p_kot_number: kot, p_status: status });

    expect((await move(kitchen, "ready")).error?.message).toBe("invalid_transition");
    expect((await move(kitchen, "pending")).error?.message).toBe("invalid_transition");
    expect((await move(cashier, "preparing")).error?.message).toBe("forbidden");
    expect((await move(coastalOwner, "preparing")).error?.message).toBe("order_not_found");

    expect((await move(kitchen, "preparing")).error).toBeNull();
    expect((await move(kitchen, "preparing")).error?.message).toBe("invalid_transition");
    expect((await ticket(orderId)).every((l) => l.kitchen_status === "preparing")).toBe(true);

    // Paying does not touch the kitchen state, and the ticket can still be completed.
    await settle(cashier, orderId, { payments: [{ method: "cash", amount: 31500 }] });
    expect((await ticket(orderId)).every((l) => l.kitchen_status === "preparing")).toBe(true);
    expect((await move(kitchen, "ready")).error).toBeNull();
    expect((await ticket(orderId)).every((l) => l.ready_at !== null)).toBe(true);
    expect((await move(owner, "served")).error).toBeNull();
    expect((await ticket(orderId)).every((l) => l.served_at !== null)).toBe(true);
  });

  it("rejects transitions on cancelled orders and direct status writes", async () => {
    const orderId = await newOrder();
    const kot = (await ticket(orderId))[0]!.kot_number!;
    const direct = await kitchen
      .from("order_items")
      .update({ kitchen_status: "ready" })
      .eq("order_id", orderId)
      .select();
    expect(direct.error?.code ?? (direct.data?.length === 0 ? "no-rows" : "updated")).not.toBe(
      "updated",
    );
    await owner.rpc("cancel_order", { p_order_id: orderId, p_reason: "Guest left" });
    const { error } = await kitchen.rpc("set_ticket_status", {
      p_order_id: orderId,
      p_kot_number: kot,
      p_status: "preparing",
    });
    expect(error?.message).toBe("order_cancelled");
  });
});
