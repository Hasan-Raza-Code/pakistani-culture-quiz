import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

loadEnv();
loadEnv({ path: ".env.test", override: true });

const PORT = 3101;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const pepper =
  process.env.SESSION_PEPPER ?? "test-pepper-0123456789abcdef0123456789abcdef";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /mobile\.spec\.ts/,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: {
    command: `npm.cmd run dev -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl ?? "",
      TEST_DATABASE_URL: testDatabaseUrl ?? "",
      SESSION_PEPPER: pepper,
      RATE_LIMIT_PRESET: "e2e",
      NEXT_PUBLIC_APP_URL: baseURL,
      APP_URL: baseURL,
    },
  },
  outputDir: path.join("test-results", "playwright"),
});
