import { expect, test } from "@playwright/test";

import { authFile, signInViaUi } from "./helpers";

// Read-only smoke checks that also run in Firefox and WebKit (see playwright.config.ts).

test("cashier signs in, builds a cart, opens an invoice and its PDF, signs out", async ({
  page,
}) => {
  await signInViaUi(page, "urbanCashier");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: /^Good (morning|afternoon|evening), / }),
  ).toBeVisible();

  await page.goto("/pos");
  await page.getByRole("button", { name: "Add Paneer Tikka" }).click();
  const bar = page.getByRole("button", { name: /^View order/ });
  if (await bar.isVisible()) await bar.click();
  const cart = page.getByRole("region", { name: "Current order" }).last();
  await expect(cart.getByRole("listitem", { name: "Paneer Tikka" })).toBeVisible();
  await expect(cart.getByTestId("cart-total")).toHaveText("₹345.45");
  await cart.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Clear items" }).click();

  await page.goto("/invoices");
  await page.getByTestId("invoice-row").first().getByRole("link").first().click();
  await expect(page.getByTestId("invoice-document")).toBeVisible();
  const href = await page.getByRole("link", { name: "Download PDF" }).getAttribute("href");
  const pdf = await page.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test.describe("kitchen display", () => {
  test.use({ storageState: authFile("urbanKitchen") });

  test("renders tickets without prices", async ({ page }) => {
    await page.goto("/kitchen");
    await expect(page.getByTestId("kitchen-ticket").first()).toBeVisible();
    await expect(page.getByText(/₹/)).toHaveCount(0);
  });
});
