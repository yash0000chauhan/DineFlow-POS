import { expect, test } from "@playwright/test";

import { authFile, mainNav } from "./helpers";

test.describe("waiter", () => {
  test.use({ storageState: authFile("urbanWaiter") });

  test("cannot open checkout or invoices", async ({ page }) => {
    await page.goto("/orders?status=active&range=all");
    await page.getByTestId("order-row").first().getByRole("link").first().click();
    await expect(page.getByRole("heading", { name: /^Order #/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Checkout" })).toHaveCount(0);
    const orderUrl = page.url();
    await page.goto(`${orderUrl}/checkout`);
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Confirm payment/ })).toHaveCount(0);
    await page.goto("/invoices");
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
  });
});

test.describe("kitchen staff", () => {
  test.use({ storageState: authFile("urbanKitchen") });

  test("see the kitchen display but no money, invoices or PDFs", async ({ page }) => {
    await page.goto("/dashboard");
    const nav = await mainNav(page);
    await expect(nav.getByRole("link")).toHaveText([
      "Dashboard",
      "Orders",
      "Kitchen Display",
      "Menu",
    ]);
    await page.keyboard.press("Escape");

    await page.goto("/kitchen");
    await expect(page.getByRole("heading", { name: "Kitchen" })).toBeVisible();
    await expect(page.getByTestId("kitchen-ticket").first()).toBeVisible();
    await expect(page.getByText(/₹/)).toHaveCount(0);

    await page.goto("/invoices");
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
    const pdf = await page.request.get("/api/invoices/00000000-0000-4000-8000-000000000000/pdf");
    expect(pdf.status()).toBe(403);
  });
});

test.describe("cashier", () => {
  test.use({ storageState: authFile("urbanCashier") });

  test("checkout works with the keyboard (nothing is submitted)", async ({ page }) => {
    await page.goto("/orders?status=active&range=all");
    await page.getByTestId("order-row").first().getByRole("link").first().click();
    await page.getByRole("link", { name: "Checkout" }).click();
    const payable = page.getByTestId("amount-payable");
    const before = await payable.textContent();

    await page.getByRole("radio", { name: "None" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Percent" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("radio", { name: "Percent" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Discount (%)")).toBeFocused();
    await page.keyboard.type("10");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Reason")).toBeFocused();
    await page.keyboard.type("Keyboard check");
    await expect(payable).not.toHaveText(before!);

    await page.getByRole("radio", { name: "Cash" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "UPI" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByLabel("UPI transaction ID (optional)")).toBeVisible();
    await page.getByLabel("UPI transaction ID (optional)").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Split between methods" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /Confirm payment/ })).toBeFocused();
  });

  test("sees invoices, can download a PDF but has no kitchen display", async ({ page }) => {
    await page.goto("/invoices");
    const row = page.getByTestId("invoice-row").first();
    await expect(row).toBeVisible();
    const href = await row.getByRole("link", { name: /as PDF$/ }).getAttribute("href");
    const pdf = await page.request.get(href!);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    const missing = await page.request.get("/api/invoices/not-a-uuid/pdf");
    expect(missing.status()).toBe(404);
    await page.goto("/kitchen");
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
  });
});
