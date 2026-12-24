import { expect, test } from "@playwright/test";

import { dashboardMetricsSchema } from "@/features/dashboard/schemas";
import { formatMoney } from "@/lib/money";

import { URBAN_KITCHEN_ID } from "../fixtures/demo";
import { signedInClient } from "../fixtures/supabase";
import { authFile, mainNav } from "./helpers";

test.describe("owner dashboard (The Urban Kitchen)", () => {
  test.use({ storageState: authFile("urbanOwner") });

  test("shows the database figures, charts and live lists", async ({ page }) => {
    const db = await signedInClient("urbanOwner");
    const { data } = await db.rpc("dashboard_metrics", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_range: "30d",
    });
    await db.auth.signOut({ scope: "local" });
    const metrics = dashboardMetricsSchema.parse(data);

    await page.goto("/dashboard?range=30d");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Rahul");
    await expect(page.getByText("The Urban Kitchen · Owner")).toBeVisible();

    await expect(page.getByTestId("kpi-revenue")).toContainText(
      formatMoney(metrics.summary.revenue!),
    );
    await expect(page.getByTestId("kpi-orders")).toContainText(
      String(metrics.summary.completed_orders),
    );
    await expect(page.getByTestId("kpi-aov")).toContainText(
      formatMoney(metrics.summary.average_order_value!),
    );
    await expect(page.getByTestId("kpi-occupancy")).toContainText(
      `${metrics.summary.tables_occupied} of ${metrics.summary.tables_total} tables occupied now`,
    );

    await expect(
      page.getByRole("img", { name: "Revenue trend chart" }).locator("svg path").first(),
    ).toBeVisible();
    await expect(page.getByTestId("payment-methods")).toContainText("UPI");
    await expect(page.getByTestId("top-items").getByRole("listitem")).toHaveCount(5);
    await expect(page.getByTestId("top-items")).toContainText(metrics.top_items[0]!.name);
    await expect(page.getByTestId("recent-orders").getByRole("listitem").first()).toBeVisible();
  });

  test("date range filter updates the period and survives a reload", async ({ page }) => {
    await page.goto("/dashboard");
    const range = page.getByRole("navigation", { name: "Date range" });
    await expect(range.getByRole("link", { name: "Today" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await range.getByRole("link", { name: "Last 7 days" }).click();
    await expect(page).toHaveURL(/range=7d/);
    await expect(page.getByTestId("kpi-revenue")).toContainText("invoices last 7 days");
    await page.reload();
    await expect(range.getByRole("link", { name: "Last 7 days" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("quick action opens the new item form", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByTestId("quick-actions").getByRole("link", { name: "Add menu item" }).click();
    await expect(page.getByRole("dialog", { name: "New menu item" })).toBeVisible();
    await expect(page).toHaveURL(/\/menu$/);
  });

  test("navigation lists only finished modules", async ({ page }) => {
    await page.goto("/dashboard");
    const nav = await mainNav(page);
    await expect(nav.getByRole("link")).toHaveText([
      "Dashboard",
      "Point of Sale",
      "Tables",
      "Orders",
      "Kitchen Display",
      "Invoices",
      "Menu",
      "Reports",
      "Settings",
    ]);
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

test.describe("kitchen dashboard", () => {
  test.use({ storageState: authFile("urbanKitchen") });

  test("shows operations but no financial figures", async ({ page }) => {
    await page.goto("/dashboard?range=7d");
    await expect(page.getByTestId("kpi-orders")).toBeVisible();
    await expect(page.getByTestId("kpi-revenue")).toHaveCount(0);
    await expect(page.getByTestId("kpi-aov")).toHaveCount(0);
    await expect(page.getByText("Orders trend")).toBeVisible();
    await expect(
      page.getByText("Payment details are visible to owners, managers and cashiers."),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText("₹");
  });
});

test.describe("restaurant without sales", () => {
  // Coastal Curry House is seeded with no orders. Spice Route can accumulate cancelled
  // orders, which correctly appear under Recent orders and hide the empty state.
  test.use({ storageState: authFile("coastalOwner") });

  test("shows meaningful empty states instead of fake numbers", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByText("Coastal Curry House · Owner")).toBeVisible();
    await expect(page.getByText("The Urban Kitchen")).toHaveCount(0);
    await expect(page.getByTestId("kpi-revenue")).toContainText("₹0.00");
    await expect(page.getByText("No completed orders today")).toBeVisible();
    await expect(page.getByText("No payments recorded")).toBeVisible();
    await expect(page.getByText("No items sold yet")).toBeVisible();
    await expect(page.getByText("No orders yet")).toBeVisible();
  });
});
