import { expect, test } from "@playwright/test";

import { ensureQaFixtures } from "../fixtures/qa-restaurant";
import { signedInClient } from "../fixtures/supabase";
import { authFile } from "./helpers";

test.describe("table management (QA restaurant)", () => {
  test.use({ storageState: authFile("onboarding") });

  test.beforeAll(async ({}, testInfo) => {
    if (testInfo.project.name !== "desktop-chromium") return;
    const qa = await signedInClient("onboarding");
    await ensureQaFixtures(qa);
    await qa.auth.signOut({ scope: "local" });
  });

  test("creates, rejects duplicates, edits, filters, deactivates and restores", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "creates data; desktop only");
    const label = `E${Date.now().toString(36).slice(-5).toUpperCase()}`;

    await page.goto("/tables");
    await page.getByRole("button", { name: "New table" }).click();
    let dialog = page.getByRole("dialog", { name: "New table" });
    await dialog.getByLabel("Table name").fill("Q1");
    await dialog.getByLabel("Area").fill("QA Patio");
    await dialog.getByLabel("Seats").fill("4");
    await dialog.getByRole("button", { name: "Add table" }).click();
    await expect(dialog.getByText("A table with this name already exists.")).toBeVisible();

    await dialog.getByLabel("Table name").fill(label);
    await dialog.getByRole("button", { name: "Add table" }).click();
    await expect(page.getByText(`Table ${label} added`)).toBeVisible();

    const card = page.getByRole("listitem", { name: `Table ${label}` });
    await expect(card).toContainText("4 seats");
    await expect(card.getByText("Available")).toBeVisible();

    await card.getByRole("button", { name: `Actions for table ${label}` }).click();
    await page.getByRole("menuitem", { name: "Edit table" }).click();
    dialog = page.getByRole("dialog", { name: "Edit table" });
    await dialog.getByLabel("Seats").fill("6");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(`Table ${label} updated`)).toBeVisible();
    await expect(card).toContainText("6 seats");

    await page.getByLabel("Search tables").fill(label);
    await expect(page.getByTestId("table-card")).toHaveCount(1);
    await page.getByLabel("Search tables").fill("");

    await card.getByRole("button", { name: `Actions for table ${label}` }).click();
    await page.getByRole("menuitem", { name: "Deactivate" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Deactivate" }).click();
    await expect(page.getByText(`Table ${label} deactivated`)).toBeVisible();
    await expect(card).toHaveCount(0);

    await page.getByLabel("Filter by status").click();
    await page.getByRole("option", { name: "Deactivated" }).click();
    await expect(card.getByText("Deactivated")).toBeVisible();
    await card.getByRole("button", { name: `Actions for table ${label}` }).click();
    await page.getByRole("menuitem", { name: "Restore" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Restore" }).click();
    await expect(page.getByText(`Table ${label} restored`)).toBeVisible();
    await page.getByLabel("Filter by status").click();
    await page.getByRole("option", { name: "Available" }).click();
    await expect(card.getByText("Available")).toBeVisible();

    await card.getByRole("button", { name: `Actions for table ${label}` }).click();
    await page.getByRole("menuitem", { name: "Deactivate" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Deactivate" }).click();
    await expect(card).toHaveCount(0);
  });
});

test.describe("table management (waiter)", () => {
  test.use({ storageState: authFile("urbanWaiter") });

  test("waiters see the floor but cannot manage tables", async ({ page }) => {
    await page.goto("/tables");
    await expect(page.getByTestId("table-card").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "New table" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Actions for table/ })).toHaveCount(0);
  });
});
