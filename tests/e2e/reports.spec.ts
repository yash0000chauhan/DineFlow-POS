import { expect, test } from "@playwright/test";

import { formatMoney } from "@/lib/money";

import { URBAN_KITCHEN_ID } from "../fixtures/demo";
import { signedInClient } from "../fixtures/supabase";
import { authFile } from "./helpers";

// A fixed window of the seeded history, so the numbers don't depend on today's date.
const FROM = "2026-11-24";
const TO = "2026-12-23";

test.describe("sales reports (manager)", () => {
  test.use({ storageState: authFile("urbanManager") });

  test("summary, breakdown and CSV agree with the database", async ({ page }) => {
    const manager = await signedInClient("urbanManager");
    const { data, error } = await manager.rpc("sales_report", {
      p_restaurant_id: URBAN_KITCHEN_ID,
      p_from: FROM,
      p_to: TO,
    });
    await manager.auth.signOut({ scope: "local" });
    expect(error).toBeNull();
    const report = data as {
      summary: {
        invoice_count: number;
        total_billed: number;
        net_sales: number;
        tax: number;
        collected: number;
      };
    };

    await page.goto(`/reports?preset=custom&from=${FROM}&to=${TO}`);
    await expect(page.getByRole("link", { name: "Custom" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByTestId("report-range")).toContainText(
      `${report.summary.invoice_count} invoices`,
    );
    await expect(page.getByTestId("report-total")).toContainText(
      formatMoney(report.summary.total_billed),
    );
    await expect(page.getByTestId("report-net")).toContainText(
      formatMoney(report.summary.net_sales),
    );
    const breakdown = page.getByTestId("report-breakdown");
    await expect(breakdown).toContainText(`Tax collected${formatMoney(report.summary.tax)}`);
    await expect(breakdown).toContainText("Payments match the billed total.");
    await expect(page.getByTestId("report-row")).toHaveCount(20);
    await expect(page.getByRole("img", { name: "Revenue trend chart" })).toBeVisible();

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Export CSV" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`sales-${FROM}-to-${TO}.csv`);
    const chunks: Buffer[] = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
    const lines = Buffer.concat(chunks).toString("utf8").replace("\uFEFF", "").trim().split("\r\n");
    expect(lines[0]).toContain("Invoice number,Issued at,Order number");
    expect(lines).toHaveLength(report.summary.invoice_count + 1);
    const paise = (v: string) => Math.round(Number(v) * 100);
    let total = 0;
    let collected = 0;
    for (const line of lines.slice(1)) {
      const cells = line.split(",");
      total += paise(cells[9]!);
      collected += paise(cells[10]!) + paise(cells[11]!) + paise(cells[12]!) + paise(cells[13]!);
    }
    expect(total).toBe(report.summary.total_billed);
    expect(collected).toBe(report.summary.collected);
  });

  test("presets, custom validation and empty periods", async ({ page }) => {
    await page.goto("/reports");
    await expect(page.getByRole("link", { name: "Last 30 days" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.getByRole("link", { name: "Custom" }).click();
    await page.getByLabel("From").fill("2026-12-10");
    await page.getByLabel("To").fill("2026-12-01");
    await page.getByRole("button", { name: "Show report" }).click();
    await expect(page.getByText("The end date is before the start date.")).toBeVisible();
    await page.goto("/reports?preset=custom&from=2020-01-01&to=2020-01-31");
    await expect(page.getByText("No sales in this period")).toBeVisible();
    await page.getByRole("link", { name: "Show last 30 days" }).click();
    await expect(page).toHaveURL(/\/reports$/);
  });
});

test.describe("sales reports access", () => {
  test.use({ storageState: authFile("urbanCashier") });

  test("cashiers can't open reports or export CSV", async ({ page }) => {
    await page.goto("/reports");
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
    const csv = await page.request.get(`/api/reports/sales?from=${FROM}&to=${TO}`);
    expect(csv.status()).toBe(403);
  });
});
