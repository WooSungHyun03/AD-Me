import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";
import { localRuntime } from "./tests/support/local-qa.mjs";
process.env.ADME_ACCOUNTS_FILE = "output/dev-a-db/accounts.local.json";
process.env.ADME_LOCAL_QA = "1";
// Local suites can run beside other Supabase projects; never assume the legacy
// `AD-Me` container or its Mailpit port when the marked QA stack is elsewhere.
const runtime = localRuntime();
process.env.ADME_DB_CONTAINER = runtime.DB_CONTAINER;
process.env.ADME_E2E_ISOLATED_YOUTUBE = "1";
process.env.MAILPIT_URL = runtime.MAILPIT_URL;
process.env.ADME_ACCOUNTS_FILE = resolve(
  "output/dev-a-db/accounts.local.json",
);
export default defineConfig({
  // The isolated QA project uses the same real authentication budgets as production.
  // Reset only its disposable rate windows during browser E2E.
  globalSetup: "./tests/support/e2e-auth-budget.ts",
  preserveOutput: "always",
  testDir: "./tests",
  testMatch: ["e2e/**/*.spec.ts", "local-browser/**/*.spec.ts"],
  timeout: 90000,
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL ?? "https://127.0.0.1:3143",
    channel: "chrome",
    trace: "off",
    ignoreHTTPSErrors: true,
    actionTimeout: 15000,
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: process.env.BASE_URL ? undefined : {
    command: "node scripts/serve-local-qa.mjs",
    url: "https://127.0.0.1:3143",
    ignoreHTTPSErrors: true,
    timeout: 120000,
  },
});
