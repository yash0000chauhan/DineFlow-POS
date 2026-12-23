import { expect, type Page, test } from "@playwright/test";

import { authFile, signInViaUi } from "./helpers";

const count = (page: Page) => page.getByTestId("menu-result-count");

test.describe("menu browsing (waiter, read-only)", () => {
  test.use({ storageState: authFile("urbanWaiter") });

  test("lists the full menu with photos and food marks but no edit controls", async ({ page }) => {
    await page.goto("/menu");
    await expect(page.getByRole("heading", { name: "Menu", level: 1 })).toBeVisible();
    await expect(count(page)).toHaveText("38 items");
    await expect(
      page
        .getByRole("article", { name: "Paneer Tikka" })
        .getByRole("img", { name: "Paneer Tikka" }),
    ).toBeVisible();
    await expect(page.getByRole("img", { name: "Vegetarian" }).first()).toBeVisible();
    await expect(page.getByRole("img", { name: "Non-vegetarian" }).first()).toBeVisible();

    await expect(page.getByRole("button", { name: "New item" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Categories" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Actions for/ })).toHaveCount(0);
    await expect(page.getByRole("switch")).toHaveCount(0);
  });

  test("search, category, status and layout persist in the URL", async ({ page }) => {
    await page.goto("/menu");
    await page.getByLabel("Search menu").fill("biryani");
    await expect(page).toHaveURL(/q=biryani/);
    await expect(count(page)).toHaveText("4 items");
    await page.reload();
    await expect(page.getByLabel("Search menu")).toHaveValue("biryani");
    await expect(count(page)).toHaveText("4 items");

    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(count(page)).toHaveText("38 items");

    await page
      .getByRole("navigation", { name: "Categories" })
      .getByRole("link", { name: /^Desserts/ })
      .click();
    await expect(count(page)).toHaveText("5 items");

    await page.getByRole("combobox", { name: "Filter by status" }).click();
    await page.getByRole("option", { name: "Sold out" }).click();
    await expect(count(page)).toHaveText("1 item");
    await expect(page.getByRole("article", { name: "Gajar Halwa" })).toBeVisible();

    await page.getByRole("radio", { name: "List view" }).click();
    await expect(page).toHaveURL(/view=list/);
    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("row", { name: "Gajar Halwa" })).toBeVisible();
  });

  test("search with no match shows an empty state", async ({ page }) => {
    await page.goto("/menu?q=pizza");
    await expect(page.getByText("No items match these filters")).toBeVisible();
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(count(page)).toHaveText("38 items");
  });
});

test.describe("menu image fallback", () => {
  test.use({ storageState: authFile("owner") });

  test("items without a photo show a placeholder", async ({ page }) => {
    await page.goto("/menu?q=Tandoori%20Chicken");
    const card = page.getByRole("article", { name: "Tandoori Chicken (Half)" });
    await expect(card.getByTestId("menu-image-fallback")).toBeVisible();
  });
});

test.describe("menu management (owner of the QA restaurant)", () => {
  // Creates data only in the dedicated QA restaurant and archives it at the end.
  test.skip(({ isMobile }) => isMobile, "Runs on desktop only: creates data");

  test("create, edit price, toggle availability and archive", async ({ page }) => {
    const stamp = Date.now().toString(36);
    const category = `QA Category ${stamp}`;
    const item = `QA Thali ${stamp}`;

    await signInViaUi(page, "onboarding");
    await expect(page.getByText("QA Onboarding Kitchen · Owner")).toBeVisible();
    await page.goto("/menu");

    await test.step("create a category", async () => {
      await page.getByRole("button", { name: "Categories" }).click();
      await page.getByRole("button", { name: "New category" }).click();
      const dialog = page.getByRole("dialog", { name: "New category" });
      await dialog.getByRole("button", { name: "Create category" }).click();
      await expect(dialog.getByText("Category name is required")).toBeVisible();
      await dialog.getByLabel("Category name").fill(category);
      await dialog.getByRole("button", { name: "Create category" }).click();
      await expect(page.getByText(`Category "${category}" created`)).toBeVisible();
      const sheet = page.getByRole("dialog", { name: "Categories" });
      await expect(sheet.getByTestId("category-list")).toContainText(category);
      await sheet.getByRole("button", { name: "Close" }).click();
      await expect(sheet).toBeHidden();
      const chip = page
        .getByRole("navigation", { name: "Categories" })
        .getByRole("link", { name: new RegExp(category) });
      await chip.click();
      await expect(page).toHaveURL(/category=/);
      await expect(chip).toHaveAttribute("aria-current", "page");
      await expect(count(page)).toHaveText("0 items");
    });

    await test.step("create an item with validation, price and photo", async () => {
      await page.getByRole("button", { name: "New item" }).click();
      const dialog = page.getByRole("dialog", { name: "New menu item" });
      await expect(dialog.getByRole("combobox", { name: "Category" })).toHaveText(category);
      await dialog.getByRole("button", { name: "Add item" }).click();
      await expect(dialog.getByText("Item name is required")).toBeVisible();
      await expect(dialog.getByText("Price is required")).toBeVisible();

      await dialog.getByLabel("Item name").fill(item);
      await dialog.getByLabel("Price (₹)").fill("12.345");
      await dialog.getByRole("button", { name: "Add item" }).click();
      await expect(dialog.getByText("Enter a price like 249 or 249.50")).toBeVisible();
      await dialog.getByLabel("Price (₹)").fill("249.50");
      await dialog.getByLabel("Description").fill("Seasonal vegetarian thali");
      await dialog
        .getByLabel("Upload photo")
        .setInputFiles("public/images/menu/veg-dum-biryani.jpg");
      await expect(page.getByText("Photo uploaded")).toBeVisible();
      await dialog.getByRole("button", { name: "Add item" }).click();
      await expect(page.getByText(`${item} added to the menu`)).toBeVisible();

      const card = page.getByRole("article", { name: item });
      await expect(card.getByTestId("menu-item-price")).toHaveText("₹249.50");
      await expect(card.getByRole("img", { name: item })).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole("article", { name: item }).getByTestId("menu-item-price"),
      ).toHaveText("₹249.50");
    });

    await test.step("change the price", async () => {
      await page.getByRole("button", { name: `Actions for ${item}` }).click();
      await page.getByRole("menuitem", { name: "Edit item" }).click();
      const dialog = page.getByRole("dialog", { name: "Edit menu item" });
      await expect(dialog.getByLabel("Price (₹)")).toHaveValue("249.50");
      await dialog.getByLabel("Price (₹)").fill("275");
      await dialog.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText(`${item} updated`)).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole("article", { name: item }).getByTestId("menu-item-price"),
      ).toHaveText("₹275.00");
    });

    await test.step("toggle availability", async () => {
      const toggle = page.getByRole("switch", { name: `${item} available` });
      await expect(toggle).toBeChecked();
      await toggle.click();
      await expect(page.getByText(`${item} marked unavailable`)).toBeVisible();
      await page.reload();
      await expect(page.getByRole("switch", { name: `${item} available` })).not.toBeChecked();
      await expect(
        page.getByRole("article", { name: item }).getByText("Sold out").first(),
      ).toBeVisible();
    });

    await test.step("archive the item with confirmation", async () => {
      await page.getByRole("button", { name: `Actions for ${item}` }).click();
      await page.getByRole("menuitem", { name: "Archive item" }).click();
      const confirm = page.getByRole("alertdialog", { name: `Archive ${item}?` });
      await confirm.getByRole("button", { name: "Archive" }).click();
      await expect(page.getByText(`${item} archived`)).toBeVisible();
      await expect(page.getByRole("article", { name: item })).toHaveCount(0);

      await page.getByRole("combobox", { name: "Filter by status" }).click();
      await page.getByRole("option", { name: "Archived" }).click();
      await expect(page.getByRole("article", { name: item })).toBeVisible();
    });

    await test.step("archive the category", async () => {
      await page.getByRole("button", { name: "Categories" }).click();
      await page
        .getByRole("dialog", { name: "Categories" })
        .getByRole("button", { name: `Archive ${category}` })
        .click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
      await expect(page.getByText(`${category} archived`)).toBeVisible();
      await expect(
        page.getByTestId("category-list").getByRole("listitem").filter({ hasText: category }),
      ).toContainText("Archived");
    });
  });
});
