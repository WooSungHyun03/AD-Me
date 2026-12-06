import { defineConfig, devices } from "@playwright/test";
import { localTestEnv } from "./tests/support/local-qa.mjs";
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";
const loopbackBase = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseURL);
if (
  process.env.BASE_URL &&
  !loopbackBase &&
  process.env.ADME_ALLOW_REMOTE_E2E !== "1"
)
  throw new Error(
    "Remote E2E is disabled by default. Use an isolated local database or explicitly set ADME_ALLOW_REMOTE_E2E=1.",
  );
const webPort = new URL(baseURL).port || "3000";
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/support/e2e-auth-budget.ts",
  timeout: 90000,
  // CI serves with `next dev`: first compiles routinely exceed the 5 s default on mobile runs.
  expect: { timeout: process.env.CI ? 15000 : 5000 },
  // CI's `next dev` server sometimes drops connections under load; one retry, and retried passes are still reported as flaky.
  retries: process.env.CI ? 1 : 0,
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
  webServer: loopbackBase
    ? {
      command: `npm run dev -- --hostname 127.0.0.1 --port ${webPort}`,
      url: baseURL,
      // Never reuse a developer's already-running app, which may have loaded
      // .env.local with hosted Supabase credentials before Playwright starts.
      reuseExistingServer: false,
      timeout: 120000,
      // Fail closed to the isolated QA Supabase config. Do not let Next.js
      // load a developer's .env.local and send browser tests to production.
      env: {
        ...localTestEnv(),
        NEXT_PUBLIC_APP_URL: baseURL,
        ADME_LOCAL_APP_ORIGIN: baseURL,
        ADME_E2E_ISOLATED_YOUTUBE: process.env.ADME_E2E_ISOLATED_YOUTUBE ?? "1",
        SERVICE_MODE: process.env.SERVICE_MODE ?? "test_demo",
        // Tests insert channels and expect to see them at once (same as scripts/serve-local-qa.mjs).
        ADME_DIRECTORY_REVALIDATE_SECONDS: "0",
      },
    }
    : undefined,
});
