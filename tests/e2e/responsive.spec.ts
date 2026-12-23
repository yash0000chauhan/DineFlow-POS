import { expect, type Page, test } from "@playwright/test";

import { authFile } from "./helpers";

test.use({ storageState: authFile("urbanOwner") });

async function expectNoOverflow(page: Page) {
  const deviceWidth = page.viewportSize()!.width;
  // Mobile browsers widen the layout viewport to fit oversized content, which hides overflow
  // from scrollWidth alone; compare against the real device width as well.
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(innerWidth).toBe(deviceWidth);
  expect(scrollWidth).toBeLessThanOrEqual(deviceWidth);
}

for (const path of [
  "/dashboard?range=7d",
  "/menu",
  "/menu?view=list",
  "/settings",
  "/pos",
  "/tables",
  "/orders?range=30d",
  "/kitchen",
  "/invoices",
  "/reports",
]) {
  test(`${path} fits the screen without horizontal overflow`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expectNoOverflow(page);
  });
}

test("invoice details fit the screen", async ({ page }) => {
  await page.goto("/invoices");
  await page.getByTestId("invoice-row").first().getByRole("link").first().click();
  await expect(page.getByTestId("invoice-document")).toBeVisible();
  await expectNoOverflow(page);
});

test("checkout fits the screen (nothing is submitted)", async ({ page }) => {
  await page.goto("/orders?status=active&range=all");
  await page.getByTestId("order-row").first().getByRole("link").first().click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await expect(page.getByTestId("amount-payable")).toBeVisible();
  await page.getByRole("button", { name: "Split between methods" }).click();
  await expect(page.getByRole("group", { name: "Payment 2" })).toBeVisible();
  await expectNoOverflow(page);
});
