import { expect, type Page, test } from "@playwright/test";

import { cancelOpenQaOrders, ensureQaFixtures } from "../fixtures/qa-restaurant";
import { signedInClient } from "../fixtures/supabase";
import { authFile } from "./helpers";

const cart = (page: Page) => page.getByRole("region", { name: "Current order" }).last();

async function openCart(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    const bar = page.getByRole("button", { name: /^View order/ });
    await bar.click();
  }
  return cart(page);
}

test.describe("POS menu and cart (waiter, nothing is submitted)", () => {
  test.use({ storageState: authFile("urbanWaiter") });

  test("searches, filters by category and blocks sold-out dishes", async ({ page }) => {
    await page.goto("/pos");
    const menu = page.getByTestId("pos-menu");
    await page.getByLabel("Search dishes").fill("biryani");
    await expect(menu.getByRole("listitem")).toHaveCount(4);
    await page.getByRole("button", { name: "Clear search" }).click();

    await page
      .getByRole("group", { name: "Categories" })
      .getByRole("button", { name: "Desserts" })
      .click();
    await expect(menu.getByRole("listitem")).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Gajar Halwa (sold out)" })).toBeDisabled();
  });

  test("adds, changes quantities, notes, removes and clears; the cart survives a reload", async ({
    page,
  }) => {
    await page.goto("/pos");
    await page.getByRole("button", { name: "Add Paneer Tikka" }).click();
    await page.getByRole("button", { name: "Add Paneer Tikka" }).click();
    await page.getByRole("button", { name: "Add Masala Chai" }).click();
    await expect(
      page.getByRole("button", { name: "Add Paneer Tikka" }).getByLabel("2 in order"),
    ).toBeVisible();

    const panel = await openCart(page);
    const tikka = panel.getByRole("listitem", { name: "Paneer Tikka" });
    await expect(tikka.getByLabel("Quantity of Paneer Tikka")).toHaveText("2");
    await tikka.getByRole("button", { name: "Increase Paneer Tikka" }).click();
    await expect(tikka.getByLabel("Quantity of Paneer Tikka")).toHaveText("3");
    await tikka.getByRole("button", { name: "Decrease Paneer Tikka" }).click();
    await expect(tikka.getByLabel("Quantity of Paneer Tikka")).toHaveText("2");
    await expect(tikka.getByTestId("line-total")).toHaveText("₹658.00");

    await tikka.getByRole("button", { name: "Note" }).click();
    await tikka.getByLabel("Note for Paneer Tikka").fill("Extra spicy");

    // 2 × 329 + 79 = 737; GST 5% = 36.85; total 773.85
    await expect(panel.getByTestId("cart-total")).toHaveText("₹773.85");

    await panel.getByRole("button", { name: "Remove Masala Chai" }).click();
    await expect(panel.getByRole("listitem", { name: "Masala Chai" })).toHaveCount(0);

    await page.reload();
    const restored = await openCart(page);
    await expect(
      restored
        .getByRole("listitem", { name: "Paneer Tikka" })
        .getByLabel("Quantity of Paneer Tikka"),
    ).toHaveText("2");
    await expect(restored.getByLabel("Note for Paneer Tikka")).toHaveValue("Extra spicy");

    await restored.getByRole("button", { name: "Clear" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Clear items" }).click();
    await expect(restored.getByText("Tap a dish to add it to the order.")).toBeVisible();
  });

  test("dine-in requires a table before sending", async ({ page }) => {
    await page.goto("/pos");
    await page.getByRole("button", { name: "Add Butter Naan" }).click();
    const panel = await openCart(page);
    await panel.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(panel.getByText("Choose a table for dine-in orders")).toBeVisible();
    await panel.getByRole("button", { name: "Clear" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Clear items" }).click();
  });
});

test.describe("order workflows (QA restaurant)", () => {
  test.use({ storageState: authFile("onboarding") });
  test.skip(({ isMobile }) => isMobile, "Runs on desktop only: creates orders");
  test.describe.configure({ mode: "serial" });

  // Hooks also run for projects whose tests are skipped, so guard them explicitly; otherwise the
  // mobile worker would cancel orders the desktop tests are still using.
  test.beforeAll(async ({}, testInfo) => {
    if (testInfo.project.name !== "desktop-chromium") return;
    const qa = await signedInClient("onboarding");
    const fx = await ensureQaFixtures(qa);
    const { data: me } = await qa.auth.getUser();
    await cancelOpenQaOrders(qa, fx.restaurantId, me.user!.id);
    await qa.auth.signOut({ scope: "local" });
  });

  test.afterAll(async ({}, testInfo) => {
    if (testInfo.project.name !== "desktop-chromium") return;
    const qa = await signedInClient("onboarding");
    const fx = await ensureQaFixtures(qa);
    const { data: me } = await qa.auth.getUser();
    await cancelOpenQaOrders(qa, fx.restaurantId, me.user!.id);
    await qa.auth.signOut({ scope: "local" });
  });

  test("dine-in: start from a table, send, add items, persist, cancel", async ({ page }) => {
    await page.goto("/tables");
    const q1 = page.getByRole("listitem", { name: "Table Q1" });
    await expect(q1.getByText("Available")).toBeVisible();
    await q1.getByRole("link", { name: "Start order" }).click();

    const panel = cart(page);
    await expect(panel.getByLabel("Table")).toContainText("Q1");
    await page.getByRole("button", { name: "Add QA Masala Dosa" }).click();
    await page.getByRole("button", { name: "Add QA Masala Dosa" }).click();
    const dosa = panel.getByRole("listitem", { name: "QA Masala Dosa" });
    await dosa.getByRole("button", { name: "Note" }).click();
    await dosa.getByLabel("Note for QA Masala Dosa").fill("Less oil");
    await panel.getByRole("button", { name: "Send to kitchen" }).click();
    const sent = page.getByText(/^Order #\d+ sent to the kitchen \(KOT \d+\)$/);
    await expect(sent).toBeVisible();
    const orderNumber = (await sent.textContent())!.match(/#(\d+)/)![1];

    await page.goto("/tables");
    await expect(q1.getByText("Occupied")).toBeVisible();
    await expect(q1).toContainText(`Order #${orderNumber}`);
    await expect(q1.getByTestId("table-order-value")).toContainText("₹240.00");
    await q1.getByRole("link", { name: "Open order" }).click();

    await expect(panel.getByRole("heading", { name: `Order #${orderNumber}` })).toBeVisible();
    await expect(panel.getByTestId("sent-lines")).toContainText("2 × QA Masala Dosa");
    await page.getByRole("button", { name: "Add QA Filter Coffee" }).click();
    await panel.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(`Order #${orderNumber} saved`)).toBeVisible();

    await page.reload();
    await expect(cart(page).getByRole("listitem", { name: "QA Filter Coffee" })).toBeVisible();
    await expect(cart(page).getByTestId("sent-lines")).toContainText("QA Masala Dosa");

    await cart(page).getByRole("link", { name: "View details" }).click();
    await expect(page.getByRole("heading", { name: `Order #${orderNumber}` })).toBeVisible();
    await expect(page.getByTestId("order-line")).toHaveCount(2);
    await expect(page.getByTestId("order-line").first()).toContainText(/KOT \d+/);
    await expect(page.getByTestId("order-line").last()).toContainText("Not sent");

    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(page.getByText(/Sent to the kitchen \(KOT \d+\)/)).toBeVisible();

    await page.getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("dialog", { name: `Cancel order #${orderNumber}?` });
    await dialog.getByRole("button", { name: "Cancel order" }).click();
    await expect(dialog.getByText("Enter a reason of at least 3 characters.")).toBeVisible();
    await dialog.getByLabel("Reason").fill("Guest left before food arrived");
    await dialog.getByRole("button", { name: "Cancel order" }).click();
    await expect(page.getByText(`Order #${orderNumber} cancelled`)).toBeVisible();
    await expect(page.getByText("Cancelled: Guest left before food arrived")).toBeVisible();
    await expect(page.getByRole("link", { name: "Resume in POS" })).toHaveCount(0);

    await page.goto("/tables");
    await expect(q1.getByText("Available")).toBeVisible();
  });

  test("takeaway: hold, find in orders, resume and send", async ({ page }) => {
    await page.goto("/pos");
    const panel = cart(page);
    await panel.getByRole("radio", { name: "Takeaway" }).click();
    await panel.getByLabel("Customer name (optional)").fill("QA Takeaway Guest");
    await page.getByRole("button", { name: "Add QA Filter Coffee" }).click();
    await panel.getByRole("button", { name: "Hold" }).click();
    const held = page.getByText(/^Order #\d+ is on hold$/);
    await expect(held).toBeVisible();
    const orderNumber = (await held.textContent())!.match(/#(\d+)/)![1];
    await expect(panel.getByText("Tap a dish to add it to the order.")).toBeVisible();

    await page.goto("/orders?status=held");
    const row = page.getByRole("row", { name: `Order ${orderNumber}` });
    await expect(row).toContainText("On hold");
    await row.getByRole("link", { name: `#${orderNumber}` }).click();
    await page.getByRole("link", { name: "Resume in POS" }).click();

    await expect(cart(page).getByRole("listitem", { name: "QA Filter Coffee" })).toBeVisible();
    await cart(page).getByRole("button", { name: "Send to kitchen" }).click();
    await expect(
      page.getByText(new RegExp(`^Order #${orderNumber} sent to the kitchen`)),
    ).toBeVisible();

    await page.goto(`/orders?q=${orderNumber}&range=all`);
    await expect(page.getByRole("row", { name: `Order ${orderNumber}` })).not.toContainText(
      "On hold",
    );
  });

  test("delivery: validates customer details and saves them", async ({ page }) => {
    await page.goto("/pos");
    const panel = cart(page);
    await panel.getByRole("radio", { name: "Delivery" }).click();
    await page.getByRole("button", { name: "Add QA Masala Dosa" }).click();
    await panel.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(panel.getByText("Customer name is required for delivery")).toBeVisible();
    await expect(panel.getByText("Delivery address is required")).toBeVisible();

    await panel.getByLabel("Customer name").fill("QA Delivery Guest");
    await panel.getByLabel("Phone").fill("+91 90000 77002");
    await panel.getByLabel("Delivery address").fill("Flat 4, QA Residency, Mumbai");
    await panel.getByRole("button", { name: "Send to kitchen" }).click();
    const sent = page.getByText(/^Order #\d+ sent to the kitchen/);
    await expect(sent).toBeVisible();
    const orderNumber = (await sent.textContent())!.match(/#(\d+)/)![1];

    await page.goto(`/orders?q=${orderNumber}&range=all`);
    await page.getByRole("link", { name: `#${orderNumber}` }).click();
    await expect(page.getByText("Flat 4, QA Residency, Mumbai")).toBeVisible();
    await expect(page.getByText("QA Delivery Guest · +91 90000 77002")).toBeVisible();
  });
});

test.describe("kitchen staff", () => {
  test.use({ storageState: authFile("urbanKitchen") });

  test("can follow orders without POS access, amounts or cancel buttons", async ({ page }) => {
    await page.goto("/pos");
    await expect(page.getByText("Your role is Kitchen.")).toBeVisible();

    await page.goto("/orders?status=active&range=all");
    await expect(page.getByRole("columnheader", { name: "Amount" })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("₹");
    await page.getByTestId("order-row").first().getByRole("link").first().click();
    await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Resume in POS" })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("₹");
  });
});

test.describe("finalized orders", () => {
  test.use({ storageState: authFile("urbanOwner") });

  test("paid orders are read-only and cannot be opened in the POS", async ({ page }) => {
    await page.goto("/orders?status=paid&range=30d");
    const first = page.getByTestId("order-row").first();
    await expect(first).toContainText("Paid");
    const link = first.getByRole("link").first();
    const href = await link.getAttribute("href");
    await link.click();
    await expect(page.getByRole("link", { name: "Resume in POS" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
    await expect(page.getByTestId("order-totals")).toContainText("Invoice total");

    await page.goto(`/pos?order=${href!.split("/").pop()}`);
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  test("orders list paginates and filters by type", async ({ page }) => {
    await page.goto("/orders?range=30d");
    await expect(page.getByTestId("order-row")).toHaveCount(20);
    await page
      .getByRole("navigation", { name: "Pagination" })
      .getByRole("link", { name: "Next" })
      .click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText(/^Page 2 of \d+$/)).toBeVisible();

    await page.getByRole("combobox", { name: "Order type" }).click();
    await page.getByRole("option", { name: "Delivery" }).click();
    await expect(page).toHaveURL(/type=delivery/);
    await expect(page).not.toHaveURL(/page=2/);
    for (const row of await page.getByTestId("order-row").all()) {
      await expect(row).toContainText(/Delivery/);
    }
  });
});

test.describe("mobile cart drawer", () => {
  test.use({ storageState: authFile("urbanWaiter") });
  test.skip(({ isMobile }) => !isMobile, "Mobile layout only");

  test("opens the order as a bottom sheet", async ({ page }) => {
    await page.goto("/pos");
    await page.getByRole("button", { name: "Add Masala Chai" }).click();
    await page.getByRole("button", { name: /^View order · 1 item/ }).click();
    const sheet = page.getByRole("dialog", { name: "Current order" });
    await expect(sheet.getByRole("listitem", { name: "Masala Chai" })).toBeVisible();
    await sheet.getByRole("button", { name: "Remove Masala Chai" }).click();
    await expect(sheet.getByText("Tap a dish to add it to the order.")).toBeVisible();
  });
});
