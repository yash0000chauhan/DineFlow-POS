import { expect, test } from "@playwright/test";

import { signInViaUi } from "./helpers";

// Creates real data for the dedicated QA account. It only runs while that account has no
// restaurant yet, so repeated runs never pile up restaurants; afterwards it verifies the
// "already onboarded" redirect instead.
test.skip(({ isMobile }) => isMobile, "Runs on desktop only: creates data");

test("a new account sets up its restaurant", async ({ page }) => {
  await signInViaUi(page, "onboarding");
  // The URL passes through /dashboard before the server redirects to /onboarding, so wait for
  // the destination page itself rather than the address bar.
  const onboardingHeading = page.getByRole("heading", { name: /Let's set up your restaurant/ });
  const dashboardHeading = page.getByRole("heading", {
    level: 1,
    name: /^Good (morning|afternoon|evening)/,
  });
  await expect(onboardingHeading.or(dashboardHeading)).toBeVisible();

  if (await dashboardHeading.isVisible()) {
    test.info().annotations.push({
      type: "note",
      description: "QA account already onboarded; verified redirect away from /onboarding instead.",
    });
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText("Here is how QA Onboarding Kitchen is set up.")).toBeVisible();
    return;
  }

  await expect(page.getByRole("heading", { name: /Let's set up your restaurant/ })).toBeVisible();
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page.getByText("Restaurant name must be at least 2 characters")).toBeVisible();

  await page.getByLabel("Restaurant name").fill("QA Onboarding Kitchen");
  await page.getByLabel("Phone").fill("+91 90000 00999");
  await page.getByLabel("GST rate (%)").fill("5");
  await page.getByRole("button", { name: "Create restaurant" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Here is how QA Onboarding Kitchen is set up.")).toBeVisible();
  await expect(page.getByTestId("team-list")).toContainText("Owner");
});
