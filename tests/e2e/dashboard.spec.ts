import { expect, test } from "@playwright/test";

import { authFile, mainNav } from "./helpers";

test.describe("owner dashboard", () => {
  test.use({ storageState: authFile("owner") });

  test("shows real restaurant data", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Aarav");
    await expect(page.getByText("Here is how Spice Route Bistro is set up.")).toBeVisible();

    const overview = page.getByRole("region", { name: "Overview" });
    await expect(overview.getByText("40", { exact: true })).toBeVisible();
    await expect(overview.getByText("39 available · 8 categories")).toBeVisible();
    await expect(overview.getByText("13", { exact: true })).toBeVisible();
    await expect(overview.getByText("62 seats across 3 areas")).toBeVisible();

    const team = page.getByTestId("team-list");
    await expect(team.getByRole("listitem")).toHaveCount(5);
    await expect(team).toContainText("Priya Sharma");
    await expect(team).toContainText("manager@spiceroute.example.com");

    await expect(page.getByTestId("low-stock-list")).toContainText("Butter");
  });

  test("navigation only lists finished modules", async ({ page }) => {
    await page.goto("/dashboard");
    const nav = await mainNav(page);
    await expect(nav.getByRole("link")).toHaveText(["Dashboard", "Settings"]);
    await nav.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { name: "Restaurant settings" })).toBeVisible();
  });

  test("signed-in users see the not-found page for unknown routes", async ({ page }) => {
    const response = await page.goto("/this-route-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("auth pages redirect signed-in users to the dashboard", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
