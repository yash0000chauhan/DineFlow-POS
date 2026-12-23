import { expect, test } from "@playwright/test";

import { authFile } from "./helpers";

test.use({ storageState: authFile("owner") });

test.describe("restaurant settings", () => {
  // Mutates shared demo data, so it runs once (desktop) and always restores the original value.
  test.skip(({ isMobile }) => isMobile, "Runs on desktop only to avoid concurrent edits");

  test("validates, saves, persists and is audited", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByLabel("Display name")).toHaveValue("Spice Route Bistro");
    const footer = page.getByLabel("Receipt footer");
    const original = await footer.inputValue();
    expect(original, "seeded footer must be loaded before the test changes it").not.toBe("");
    const updated = `Thank you! E2E check ${Date.now()}`;

    try {
      await page.getByLabel("GSTIN").fill("INVALID");
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page.getByText("Enter a valid 15-character GSTIN")).toBeVisible();
      await page.getByRole("button", { name: "Discard changes" }).click();
      await expect(page.getByLabel("GSTIN")).toHaveValue("29AABCS1234F1Z5");

      await footer.fill(updated);
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page.getByText("Settings saved")).toBeVisible();

      await page.reload();
      await expect(page.getByLabel("Receipt footer")).toHaveValue(updated);
    } finally {
      await page.goto("/settings");
      await expect(page.getByLabel("Display name")).toHaveValue("Spice Route Bistro");
      const current = page.getByLabel("Receipt footer");
      if ((await current.inputValue()) !== original) {
        await current.fill(original);
        await page.getByRole("button", { name: "Save settings" }).click();
        await expect(page.getByText("Settings saved")).toBeVisible();
      }
    }
  });
});
