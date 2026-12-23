import { expect, test as setup } from "@playwright/test";

import type { DemoAccount } from "../fixtures/demo";
import { authFile, signInViaUi } from "./helpers";

const ACCOUNTS: DemoAccount[] = [
  "owner",
  "manager",
  "cashier",
  "kitchen",
  "coastalOwner",
  "urbanOwner",
  "urbanWaiter",
  "urbanKitchen",
  "onboarding",
  "qaCashier",
  "qaKitchen",
  "urbanCashier",
  "urbanManager",
];

for (const account of ACCOUNTS) {
  setup(`sign in as ${account}`, async ({ page }) => {
    await signInViaUi(page, account);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.context().storageState({ path: authFile(account) });
  });
}
