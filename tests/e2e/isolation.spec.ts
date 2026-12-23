import { expect, test } from "@playwright/test";

import { authFile } from "./helpers";

test.use({ storageState: authFile("coastalOwner") });

test("a second restaurant sees only its own dashboard and menu", async ({ page }) => {
  await page.goto("/dashboard?range=30d");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Anjali");
  await expect(page.getByText("Coastal Curry House · Owner")).toBeVisible();
  await expect(page.getByTestId("kpi-revenue")).toContainText("₹0.00");
  await expect(page.locator("body")).not.toContainText("Spice Route");
  await expect(page.locator("body")).not.toContainText("Urban Kitchen");

  await page.goto("/menu");
  await expect(page.getByTestId("menu-result-count")).toHaveText("5 items");
  await expect(page.getByRole("article", { name: "Prawn Moilee" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Butter Chicken" })).toHaveCount(0);
});
