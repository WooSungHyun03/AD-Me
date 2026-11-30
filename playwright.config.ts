import { defineConfig, devices } from "@playwright/test";
import { localTestEnv } from "./tests/support/local-qa.mjs";
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";
if (
  process.env.BASE_URL &&
  !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseURL) &&
  process.env.ADME_ALLOW_REMOTE_E2E !== "1"
)
  throw new Error(
    "Remote E2E is disabled by default. Use an isolated local database or explicitly set ADME_ALLOW_REMOTE_E2E=1.",
  );
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/support/e2e-auth-budget.ts",
  timeout: 90000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    actionTimeout: process.env.CI ? 15000 : 0,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: true,
        timeout: 120000,
        // Fail closed to the isolated QA Supabase config. Do not let Next.js
        // load a developer's .env.local and send browser tests to production.
        env: {
          ...localTestEnv(),
          NEXT_PUBLIC_APP_URL: baseURL,
          SERVICE_MODE: process.env.SERVICE_MODE ?? "test_demo",
        },
      },
});
