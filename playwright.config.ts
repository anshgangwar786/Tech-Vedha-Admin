import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running admin (they do not start one) and its database:
 * run them against local/dev data only, never production.
 *   E2E_BASE_URL       admin origin (default http://localhost:3000)
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD    an Admin-role login
 *   E2E_LEADS_EMAIL / E2E_LEADS_PASSWORD    a Leads Manager login (role-gating test)
 * Tests whose logins are not set are skipped.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
