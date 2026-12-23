import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Every page reads from a hosted Supabase project (~350 ms per round trip from here).
  expect: { timeout: 15_000 },
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      dependencies: ["setup"],
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      dependencies: ["setup"],
    },
    // Opt-in smoke tests in other engines: E2E_CROSS_BROWSER=1 npx playwright test --project=firefox --project=webkit
    ...(process.env.E2E_CROSS_BROWSER
      ? [
          {
            name: "firefox",
            testMatch: /cross-browser\.spec\.ts/,
            use: { ...devices["Desktop Firefox"], viewport: { width: 1280, height: 800 } },
            dependencies: ["setup"],
          },
          {
            name: "webkit",
            testMatch: /cross-browser\.spec\.ts/,
            use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 } },
            dependencies: ["setup"],
          },
        ]
      : []),
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- -p ${PORT}`,
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
      },
});
