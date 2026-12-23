import { expect, test } from "@playwright/test";

import { SPICE_ROUTE_ID } from "../fixtures/demo";
import { signedInClient } from "../fixtures/supabase";
import { authFile } from "./helpers";

test.use({ storageState: authFile("owner") });

test.describe("restaurant settings", () => {
  // Mutates shared demo data, so it runs once (desktop). The original value is read and restored
  // through the database API, never through the UI, so a UI failure cannot corrupt demo data.
  test.skip(({ isMobile }) => isMobile, "Runs on desktop only to avoid concurrent edits");

  test("validates, saves and persists", async ({ page }) => {
    const db = await signedInClient("owner");
    const { data: before, error } = await db
      .from("restaurants")
      .select("receipt_footer")
      .eq("id", SPICE_ROUTE_ID)
      .single();
    if (error) throw error;
    const original = before.receipt_footer;
    const updated = `Thank you! E2E check ${Date.now()}`;

    try {
      await page.goto("/settings");
      await expect(page.locator('form[data-hydrated="true"]')).toBeVisible();
      await expect(page.getByLabel("Receipt footer")).toHaveValue(original ?? "");

      await page.getByLabel("GSTIN").fill("INVALID");
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page.getByText("Enter a valid 15-character GSTIN")).toBeVisible();
      await page.getByRole("button", { name: "Discard changes" }).click();
      await expect(page.getByLabel("GSTIN")).toHaveValue("29AABCS1234F1Z5");

      await page.getByLabel("Receipt footer").fill(updated);
      await expect(page.getByLabel("Receipt footer")).toHaveValue(updated);
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page.getByText("Settings saved")).toBeVisible();

      await page.reload();
      await expect(page.locator('form[data-hydrated="true"]')).toBeVisible();
      await expect(page.getByLabel("Receipt footer")).toHaveValue(updated);

      const { data: after } = await db
        .from("restaurants")
        .select("receipt_footer")
        .eq("id", SPICE_ROUTE_ID)
        .single();
      expect(after?.receipt_footer).toBe(updated);
    } finally {
      const { error: restoreError } = await db
        .from("restaurants")
        .update({ receipt_footer: original })
        .eq("id", SPICE_ROUTE_ID);
      await db.auth.signOut({ scope: "local" });
      if (restoreError) throw restoreError;
    }
  });
});
