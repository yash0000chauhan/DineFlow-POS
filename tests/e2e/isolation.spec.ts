import { expect, test } from "@playwright/test";

import { authFile } from "./helpers";

test.use({ storageState: authFile("coastalOwner") });

test("a second restaurant sees only its own data", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByText("Here is how Coastal Curry House is set up.")).toBeVisible();

  const overview = page.getByRole("region", { name: "Overview" });
  await expect(overview.getByText("5 available · 2 categories")).toBeVisible();
  await expect(overview.getByText("14 seats across 2 areas")).toBeVisible();

  const team = page.getByTestId("team-list");
  await expect(team.getByRole("listitem")).toHaveCount(1);
  await expect(team).toContainText("Anjali Nair");
  await expect(page.locator("body")).not.toContainText("Spice Route");
});
