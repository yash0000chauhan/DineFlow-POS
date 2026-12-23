import { expect, test } from "@playwright/test";

import { authFile, mainNav } from "./helpers";

test.describe("kitchen role", () => {
  test.use({ storageState: authFile("kitchen") });

  test("cannot see or open settings", async ({ page }) => {
    await page.goto("/dashboard");
    const nav = await mainNav(page);
    await expect(nav.getByRole("link")).toHaveText([
      "Dashboard",
      "Orders",
      "Kitchen Display",
      "Menu",
    ]);
    await page.keyboard.press("Escape");

    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
    await expect(page.getByText("Your role is Kitchen.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(0);
  });

  test("sees inventory alerts but no management shortcuts", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByTestId("low-stock-list")).toBeVisible();
    const quickActions = page.getByTestId("quick-actions");
    await expect(quickActions.getByRole("link", { name: "View menu" })).toBeVisible();
    await expect(quickActions.getByRole("link", { name: "Settings" })).toHaveCount(0);
    await expect(quickActions.getByRole("link", { name: "Add menu item" })).toHaveCount(0);
  });
});

test.describe("cashier role", () => {
  test.use({ storageState: authFile("cashier") });

  test("has no settings access and no inventory panel", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByText("Your role is Cashier.")).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByText("Low stock")).toHaveCount(0);
  });
});

test.describe("manager role", () => {
  test.use({ storageState: authFile("manager") });

  test("can open settings", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Restaurant settings" })).toBeVisible();
    await expect(page.getByLabel("Display name")).toHaveValue("Spice Route Bistro");
  });
});
