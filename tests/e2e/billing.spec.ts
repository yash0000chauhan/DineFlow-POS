import { type Browser, expect, type Page, test } from "@playwright/test";

import { formatMoney } from "@/lib/money";

import {
  cancelOpenQaOrders,
  ensureQaFixtures,
  type QaFixtures,
  serveQaTickets,
} from "../fixtures/qa-restaurant";
import { signedInClient } from "../fixtures/supabase";
import { authFile } from "./helpers";

// Every test here changes data, so it runs once (desktop) against the QA restaurant only.
test.describe.configure({ mode: "serial" });
test.skip(({ isMobile }) => isMobile, "Runs on desktop only: settles orders");
test.use({ storageState: authFile("qaCashier") });

let fx: QaFixtures;

async function setServiceCharge(bps: number) {
  const owner = await signedInClient("onboarding");
  const { error } = await owner
    .from("restaurants")
    .update({ service_charge_bps: bps })
    .eq("id", fx.restaurantId);
  await owner.auth.signOut({ scope: "local" });
  if (error) throw error;
}

async function reportTotalToday(): Promise<number> {
  const owner = await signedInClient("onboarding");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const { data, error } = await owner.rpc("sales_report", {
    p_restaurant_id: fx.restaurantId,
    p_from: today,
    p_to: today,
  });
  await owner.auth.signOut({ scope: "local" });
  if (error) throw error;
  return (data as { summary: { total_billed: number } }).summary.total_billed;
}

async function cleanup() {
  const owner = await signedInClient("onboarding");
  const cashier = await signedInClient("qaCashier");
  fx = await ensureQaFixtures(owner);
  const { data: me } = await cashier.auth.getUser();
  await cancelOpenQaOrders(owner, fx.restaurantId, me.user!.id);
  await serveQaTickets(owner, fx.restaurantId);
  await owner.from("restaurants").update({ service_charge_bps: 0 }).eq("id", fx.restaurantId);
  await Promise.all([owner, cashier].map((c) => c.auth.signOut({ scope: "local" })));
}

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name === "desktop-chromium") await cleanup();
});
test.afterAll(async ({}, testInfo) => {
  if (testInfo.project.name === "desktop-chromium") await cleanup();
});

async function kitchenPage(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL, storageState: authFile("qaKitchen") });
  return context.newPage();
}

async function sendFromPos(page: Page): Promise<{ orderNumber: string; kot: string }> {
  await page
    .getByRole("region", { name: "Current order" })
    .last()
    .getByRole("button", { name: "Send to kitchen" })
    .click();
  const toast = page.getByText(/^Order #\d+ sent to the kitchen \(KOT \d+\)$/);
  await expect(toast).toBeVisible();
  const [, orderNumber, kot] = (await toast.textContent())!.match(/#(\d+).*KOT (\d+)/)!;
  return { orderNumber: orderNumber!, kot: kot! };
}

async function revenueToday(): Promise<number> {
  const cashier = await signedInClient("qaCashier");
  const { data } = await cashier.rpc("dashboard_metrics", {
    p_restaurant_id: fx.restaurantId,
    p_range: "today",
  });
  await cashier.auth.signOut({ scope: "local" });
  return (data as { summary: { revenue: number } }).summary.revenue;
}

async function apiOrder(
  type: "takeaway" | "delivery" | "dine_in",
  extra: Record<string, unknown> = {},
): Promise<{ id: string; number: number }> {
  const cashier = await signedInClient("qaCashier");
  const { data, error } = await cashier.rpc("save_order", {
    p_restaurant_id: fx.restaurantId,
    p_client_request_id: crypto.randomUUID(),
    p_type: type,
    p_lines: [
      { menu_item_id: fx.dosaId, quantity: 1 },
      { menu_item_id: fx.coffeeId, quantity: 2 },
    ],
    p_action: "send",
    ...extra,
  });
  await cashier.auth.signOut({ scope: "local" });
  if (error) throw error;
  const result = data as { order_id: string; order_number: number };
  return { id: result.order_id, number: result.order_number };
}

test("dine-in: order, kitchen, incremental ticket, discount, cash, invoice, PDF, dashboard", async ({
  page,
  browser,
  baseURL,
}) => {
  const revenueBefore = await revenueToday();
  const reportBefore = await reportTotalToday();
  // Exercise the service charge too; restored at the end of this test and in cleanup.
  await setServiceCharge(500);

  // 1–7: cashier takes a dine-in order at Q3 with notes, saves it and sends it to the kitchen.
  await page.goto("/tables");
  const q3 = page.getByRole("listitem", { name: "Table Q3" });
  await expect(q3.getByText("Available")).toBeVisible();
  await q3.getByRole("link", { name: "Start order" }).click();
  const cart = page.getByRole("region", { name: "Current order" }).last();
  await expect(cart.getByLabel("Table")).toContainText("Q3");
  await page.getByRole("button", { name: "Add QA Masala Dosa" }).click();
  await page.getByRole("button", { name: "Add QA Masala Dosa" }).click();
  await page.getByRole("button", { name: "Add QA Filter Coffee" }).click();
  const dosa = cart.getByRole("listitem", { name: "QA Masala Dosa" });
  await dosa.getByRole("button", { name: "Note" }).click();
  await dosa.getByLabel("Note for QA Masala Dosa").fill("Less oil");
  await cart.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/^Order #\d+ saved$/)).toBeVisible();
  await expect(page).toHaveURL(/\/pos\?order=/);
  const first = await sendFromPos(page);

  // 8–10: kitchen sees the ticket without any prices and starts preparing it.
  const kitchen = await kitchenPage(browser, baseURL);
  await kitchen.goto("/kitchen");
  const ticket1 = kitchen.getByRole("listitem", {
    name: `KOT ${first.kot}, order ${first.orderNumber}`,
  });
  await expect(
    kitchen
      .getByTestId("kitchen-column-pending")
      .getByRole("listitem", { name: `KOT ${first.kot}, order ${first.orderNumber}` }),
  ).toBeVisible();
  await expect(ticket1).toContainText("Table Q3");
  await expect(ticket1).toContainText("2×QA Masala Dosa");
  await expect(ticket1).toContainText("Less oil");
  await expect(kitchen.getByText(/₹/)).toHaveCount(0);
  await ticket1.getByRole("button", { name: /Start preparing/ }).click();
  await expect(
    kitchen.getByTestId("kitchen-column-preparing").getByRole("listitem", {
      name: `KOT ${first.kot}, order ${first.orderNumber}`,
    }),
  ).toBeVisible();

  // 11–14: cashier resumes the order, adds another coffee; only that goes on a new ticket.
  await page.goto("/tables");
  await q3.getByRole("link", { name: "Open order" }).click();
  await expect(cart.getByTestId("sent-lines")).toContainText("QA Masala Dosa");
  await page.getByRole("button", { name: "Add QA Filter Coffee" }).click();
  const second = await sendFromPos(page);
  expect(second.orderNumber).toBe(first.orderNumber);
  expect(Number(second.kot)).toBeGreaterThan(Number(first.kot));

  await kitchen.getByRole("button", { name: "Refresh" }).click();
  const ticket2 = kitchen.getByRole("listitem", {
    name: `KOT ${second.kot}, order ${second.orderNumber}`,
  });
  await expect(ticket2).toBeVisible();
  await expect(ticket2.getByRole("listitem")).toHaveCount(1);
  await expect(ticket2).toContainText("1×QA Filter Coffee");
  await expect(ticket1.getByRole("listitem")).toHaveCount(2);

  // 15–19: checkout with a 10% discount and cash.
  await page.goto("/tables");
  await q3.getByRole("link", { name: "Checkout table Q3" }).click();
  await expect(
    page.getByRole("heading", { name: `Checkout · Order #${first.orderNumber}` }),
  ).toBeVisible();
  await expect(page.getByTestId("checkout-line")).toHaveCount(3);
  // 2 × 120 + 60 + 60 = 360; service 5% = 18; tax 5% of 378 = 18.90 → 396.90.
  // With 10% off: 324; service 16.20; tax 5% of 340.20 = 17.01 → 357.21.
  await expect(page.getByTestId("amount-payable")).toHaveText("₹396.90");
  await page.getByRole("radio", { name: "Percent" }).click();
  await page.getByLabel("Discount (%)").fill("10");
  await page.getByRole("button", { name: /Confirm payment/ }).click();
  await expect(page.getByText("Add a short reason for the discount")).toBeVisible();
  await page.getByLabel("Reason").fill("Regular guest");
  const totals = page.getByTestId("checkout-totals");
  await expect(totals).toContainText("Discount (10%)");
  await expect(totals).toContainText("−₹36.00");
  await expect(totals).toContainText("Service charge (5%)₹16.20");
  await expect(totals).toContainText("Tax (5%)₹17.01");
  await expect(page.getByTestId("amount-payable")).toHaveText("₹357.21");
  await page.getByLabel("Cash received (₹)").fill("300");
  await page.getByRole("button", { name: /Confirm payment/ }).click();
  await expect(page.getByText("Cash received is less than the amount")).toBeVisible();
  await page.getByRole("button", { name: "₹500.00" }).click();
  await expect(page.getByTestId("change-due")).toContainText("₹142.79");
  await page.getByRole("button", { name: "Confirm payment · ₹357.21" }).click();

  // 20–21: invoice and PDF.
  const success = page.getByTestId("checkout-success");
  await expect(success.getByRole("heading", { name: "Payment recorded" })).toBeVisible();
  await expect(success.getByTestId("paid-amount")).toHaveText("₹357.21");
  await expect(success).toContainText("Change to return₹142.79");
  const invoiceNumber = (await success.locator(".font-mono").textContent())!;
  expect(invoiceNumber).toMatch(/^INV-\d{6}$/);
  const downloadPromise = page.waitForEvent("download");
  await success.getByRole("link", { name: "Download invoice" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(`${invoiceNumber}.pdf`);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const pdf = Buffer.concat(chunks);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeGreaterThan(2000);

  // 22–23: invoice history and stored payment.
  await page.goto(`/invoices?q=${invoiceNumber}&range=today`);
  const row = page.getByRole("row", { name: `Invoice ${invoiceNumber}` });
  await expect(row).toContainText("₹357.21");
  await expect(row).toContainText(`#${first.orderNumber}`);
  await row.getByRole("link", { name: invoiceNumber, exact: true }).click();
  const invoice = page.getByTestId("invoice-document");
  await expect(invoice.getByTestId("invoice-number")).toHaveText(invoiceNumber);
  await expect(invoice.getByTestId("invoice-line")).toHaveCount(3);
  await expect(invoice.getByTestId("invoice-total")).toHaveText("₹357.21");
  await expect(invoice.getByTestId("invoice-payments")).toContainText("Cash₹357.21");
  await expect(invoice).toContainText("Change returned: ₹142.79");
  await expect(invoice).toContainText("Discount reason: Regular guest");
  await expect(invoice).toContainText("Cashier");
  await expect(invoice).toContainText("QA Cashier");

  // Printing hides the app shell and shows the compact receipt.
  await page.evaluate(() => {
    (window as unknown as { printed: boolean }).printed = false;
    window.print = () => {
      (window as unknown as { printed: boolean }).printed = true;
    };
  });
  await page.getByRole("button", { name: "Print receipt" }).click();
  expect(await page.evaluate(() => (window as unknown as { printed: boolean }).printed)).toBe(true);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("region", { name: "Printable receipt" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Print receipt" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  // 24: the table is free again.
  await page.goto("/tables");
  await expect(q3.getByText("Available")).toBeVisible();

  // 25: dashboard revenue grew by exactly the invoice total.
  expect((await revenueToday()) - revenueBefore).toBe(35721);
  // 32: the sales report counts the same invoice total once.
  expect((await reportTotalToday()) - reportBefore).toBe(35721);
  await page.goto("/dashboard");
  await expect(page.getByTestId("kpi-revenue")).toContainText(formatMoney(revenueBefore + 35721));

  await setServiceCharge(0);

  // Payment does not close the kitchen tickets: the food still has to be finished and served.
  await kitchen.getByRole("button", { name: "Refresh" }).click();
  await expect(ticket1).toBeVisible();
  await ticket1.getByRole("button", { name: /Mark ready/ }).click();
  await expect(
    kitchen.getByTestId("kitchen-column-ready").getByRole("listitem", {
      name: `KOT ${first.kot}, order ${first.orderNumber}`,
    }),
  ).toBeVisible();
  await kitchen
    .getByRole("listitem", { name: `KOT ${first.kot}, order ${first.orderNumber}` })
    .getByRole("button", { name: /Mark served/ })
    .click();
  await expect(ticket1).toHaveCount(0);
  await kitchen.context().close();
});

test("takeaway paid by UPI with a reference stays in the kitchen until served", async ({
  page,
  browser,
  baseURL,
}) => {
  const order = await apiOrder("takeaway");
  await page.goto(`/orders/${order.id}`);
  await page.getByRole("link", { name: "Checkout" }).click();
  // 120 + 2 × 60 = 240; tax 12 → 252
  await expect(page.getByTestId("amount-payable")).toHaveText("₹252.00");
  await page.getByRole("radio", { name: "UPI" }).click();
  await page.getByLabel("UPI transaction ID (optional)").fill("UTR908172635401");
  await page.getByRole("button", { name: "Confirm payment · ₹252.00" }).click();
  await expect(page.getByTestId("checkout-success")).toContainText("UPI");
  await page.getByRole("link", { name: "View invoice" }).click();
  await expect(page.getByTestId("invoice-payments")).toContainText(
    "UPI · Ref UTR908172635401₹252.00",
  );
  await expect(page.getByTestId("invoice-document")).toContainText("Takeaway");

  const kitchen = await kitchenPage(browser, baseURL);
  await kitchen.goto("/kitchen");
  const ticket = kitchen
    .getByTestId("kitchen-ticket")
    .filter({ hasText: `Order #${order.number}` });
  await expect(ticket).toBeVisible();
  await ticket.getByRole("button", { name: /Start preparing/ }).click();
  await ticket.getByRole("button", { name: /Mark ready/ }).click();
  await ticket.getByRole("button", { name: /Mark served/ }).click();
  await expect(ticket).toHaveCount(0);
  await kitchen.context().close();
});

test("delivery paid by card; card numbers are refused", async ({ page }) => {
  const order = await apiOrder("delivery", {
    p_customer_name: "Meera QA",
    p_customer_phone: "9876500011",
    p_delivery_address: "12 Test Street, Bengaluru",
  });
  await page.goto(`/orders/${order.id}/checkout`);
  await page.getByRole("radio", { name: "Card" }).click();
  await page.getByLabel("Card approval code (optional)").fill("4111 1111 1111 1111");
  await page.getByRole("button", { name: /Confirm payment/ }).click();
  await expect(page.getByText(/Don't enter card numbers/)).toBeVisible();
  await page.getByLabel("Card approval code (optional)").fill("APPR 7781");
  await page.getByRole("button", { name: /Confirm payment/ }).click();
  await expect(page.getByTestId("checkout-success")).toContainText("Card");
  await page.getByRole("link", { name: "View invoice" }).click();
  const invoice = page.getByTestId("invoice-document");
  await expect(invoice).toContainText("Meera QA · 9876500011");
  await expect(invoice).toContainText("12 Test Street, Bengaluru");
  await expect(invoice.getByTestId("invoice-payments")).toContainText("Card · Ref APPR 7781");
});

test("dine-in split between cash and UPI; the table is released", async ({ page }) => {
  const order = await apiOrder("dine_in", { p_table_id: fx.tableIds[1], p_guests: 2 });
  await page.goto(`/orders/${order.id}/checkout`);
  await page.getByRole("button", { name: "Split between methods" }).click();
  const first = page.getByRole("group", { name: "Payment 1" });
  await first.getByLabel("Amount (₹)").fill("100");
  await first.getByLabel("Cash received (₹)").fill("200");
  await expect(first.getByTestId("change-due")).toContainText("₹100.00");
  await expect(page.getByTestId("split-remaining")).toHaveText("Remaining ₹152.00");
  await page.getByRole("button", { name: /Confirm payment/ }).click();
  await expect(page.getByText("Enter an amount")).toBeVisible();
  await page.getByRole("button", { name: "Fill remaining amount" }).click();
  await expect(page.getByTestId("split-remaining")).toHaveText("Fully covered");
  await page.getByRole("button", { name: "Confirm payment · ₹252.00" }).click();
  const success = page.getByTestId("checkout-success");
  await expect(success).toContainText("Cash + UPI");
  await expect(success).toContainText("Change to return₹100.00");
  await page.getByRole("link", { name: "View invoice" }).click();
  const payments = page.getByTestId("invoice-payments");
  await expect(payments).toContainText("Cash₹100.00");
  await expect(payments).toContainText("UPI₹152.00");
  await page.goto("/tables");
  await expect(
    page.getByRole("listitem", { name: "Table Q2" }).getByText("Available"),
  ).toBeVisible();
});

test("explains why an order can't be billed", async ({ page }) => {
  const paid = await apiOrder("takeaway");
  const cashier = await signedInClient("qaCashier");
  await cashier.rpc("settle_order", {
    p_order_id: paid.id,
    p_client_request_id: crypto.randomUUID(),
    p_payments: [{ method: "cash", amount: 25200 }],
  });
  const { data: unsent } = await cashier.rpc("save_order", {
    p_restaurant_id: fx.restaurantId,
    p_client_request_id: crypto.randomUUID(),
    p_type: "takeaway",
    p_lines: [{ menu_item_id: fx.coffeeId, quantity: 1 }],
    p_action: "save",
  });
  await cashier.auth.signOut({ scope: "local" });
  const owner = await signedInClient("onboarding");
  const cancelled = await apiOrder("takeaway");
  await owner.rpc("cancel_order", { p_order_id: cancelled.id, p_reason: "Guest left" });
  await owner.auth.signOut({ scope: "local" });

  await page.goto(`/orders/${paid.id}/checkout`);
  await expect(page.getByRole("heading", { name: "This order is already paid" })).toBeVisible();
  await page.getByRole("link", { name: "View invoice" }).click();
  await expect(page.getByTestId("invoice-total")).toHaveText("₹252.00");

  await page.goto(`/orders/${cancelled.id}/checkout`);
  await expect(page.getByRole("heading", { name: "This order was cancelled" })).toBeVisible();
  await expect(page.getByText("Reason: Guest left")).toBeVisible();

  const unsentId = (unsent as { order_id: string }).order_id;
  await page.goto(`/orders/${unsentId}/checkout`);
  await expect(page.getByRole("heading", { name: "Send the remaining items first" })).toBeVisible();
  await page.getByRole("link", { name: "Open in POS" }).click();
  await expect(page).toHaveURL(new RegExp(`/pos\\?order=${unsentId}`));
  await expect(page.getByRole("button", { name: "Send & checkout" })).toBeVisible();
  await page.getByRole("button", { name: "Send & checkout" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${unsentId}/checkout`));
  await expect(page.getByTestId("amount-payable")).toHaveText("₹63.00");
});

test("kitchen sees voided items and cancelled orders, and can dismiss them", async ({
  browser,
  baseURL,
}) => {
  const owner = await signedInClient("onboarding");
  const voided = await apiOrder("takeaway");
  const { data: coffee } = await owner
    .from("order_items")
    .select("id")
    .eq("order_id", voided.id)
    .eq("menu_item_id", fx.coffeeId)
    .single();
  const voidResult = await owner.rpc("cancel_order_item", {
    p_item_id: coffee!.id,
    p_reason: "Guest changed mind",
  });
  expect(voidResult.error).toBeNull();
  const cancelled = await apiOrder("takeaway");
  await owner.rpc("cancel_order", { p_order_id: cancelled.id, p_reason: "Wrong order" });
  await owner.auth.signOut({ scope: "local" });

  const kitchen = await kitchenPage(browser, baseURL);
  await kitchen.goto("/kitchen");
  const active = kitchen
    .getByTestId("kitchen-ticket")
    .filter({ hasText: `Order #${voided.number}` });
  await expect(active).toContainText("1×QA Masala Dosa");
  await expect(active.getByText("Voided")).toBeVisible();
  await expect(active.getByRole("button", { name: /Start preparing/ })).toBeVisible();

  const strip = kitchen.getByRole("region", { name: "Cancelled tickets" });
  const card = strip
    .getByTestId("kitchen-cancelled")
    .filter({ hasText: `Order #${cancelled.number}` });
  await expect(card).toContainText("Order cancelled: Wrong order");
  await card.getByRole("button", { name: "Dismiss" }).click();
  await expect(card).toHaveCount(0);
  await kitchen.reload();
  await expect(kitchen.getByRole("heading", { name: "Kitchen" })).toBeVisible();
  await expect(
    kitchen.getByTestId("kitchen-cancelled").filter({ hasText: `Order #${cancelled.number}` }),
  ).toHaveCount(0);
  await kitchen.context().close();
});
