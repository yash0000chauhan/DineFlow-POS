import { expect, test } from "@playwright/test";

import { authFile } from "./helpers";

test.use({ storageState: authFile("urbanOwner") });

for (const path of [
  "/dashboard?range=7d",
  "/menu",
  "/menu?view=list",
  "/settings",
  "/pos",
  "/tables",
  "/orders?range=30d",
]) {
  test(`${path} fits the screen without horizontal overflow`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const deviceWidth = page.viewportSize()!.width;
    // Mobile browsers widen the layout viewport to fit oversized content, which hides overflow
    // from scrollWidth alone; compare against the real device width as well.
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(innerWidth).toBe(deviceWidth);
    expect(scrollWidth).toBeLessThanOrEqual(deviceWidth);
  });
}
