import { expect, test } from "@playwright/test";

test("home page renders the foundation status", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Restaurant billing");
  await expect(page.getByTestId("env-status")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Module roadmap" })).toBeVisible();
});

test("unknown routes show the not-found page", async ({ page }) => {
  const response = await page.goto("/this-route-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("health endpoint reports status and security headers", async ({ request }) => {
  const response = await request.get("/api/health");
  expect([200, 503]).toContain(response.status());
  const body = await response.json();
  expect(body.app).toBe("DineFlow POS");
  expect(["not_configured", "reachable", "unreachable"]).toContain(body.checks.supabase);
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["x-powered-by"]).toBeUndefined();
});
