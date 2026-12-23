import { expect, type Page } from "@playwright/test";

import { DEMO_ACCOUNTS, type DemoAccount, demoPassword } from "../fixtures/demo";

export function authFile(account: DemoAccount) {
  return `playwright/.auth/${account}.json`;
}

export async function signInViaUi(page: Page, account: DemoAccount, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email").fill(DEMO_ACCOUNTS[account]);
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(account));
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Returns the main navigation, opening the mobile sheet when the sidebar is hidden. */
export async function mainNav(page: Page) {
  const menuButton = page.getByRole("button", { name: "Open navigation" });
  if (await menuButton.isVisible()) {
    await menuButton.click();
    const sheetNav = page.getByRole("dialog").getByRole("navigation", { name: "Main" });
    await expect(sheetNav).toBeVisible();
    return sheetNav;
  }
  return page.getByRole("navigation", { name: "Main" });
}
