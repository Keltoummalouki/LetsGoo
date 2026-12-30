import { execSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

// Runs against the local Supabase (npx supabase start), never the live project.
if (!process.env.E2E_URL) {
  const local = JSON.parse(
    execSync("npx supabase status --output json", {
      stdio: ["ignore", "pipe", "ignore"],
    }).toString(),
  );
  process.env.E2E_URL = local.API_URL;
  process.env.E2E_KEY = local.PUBLISHABLE_KEY;
  process.env.E2E_SECRET = local.SECRET_KEY;
}
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.E2E_URL!))
  throw new Error("The browser tests only run against a local Supabase.");

const port = 3100;
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.ts",
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure", actionTimeout: 10_000 },
  projects: [
    { name: "rules", testMatch: "rules.spec.ts" },
    { name: "desktop", testMatch: "site.spec.ts", use: devices["Desktop Chrome"] },
    { name: "phone", testMatch: "site.spec.ts", use: devices["Pixel 7"] },
  ],
  webServer: {
    command: `npx next build && npx next start -p ${port}`,
    url: `http://127.0.0.1:${port}/about`,
    timeout: 180_000,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_SUPABASE_URL: process.env.E2E_URL!,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.E2E_KEY!,
      NEXT_PUBLIC_SENTRY_DSN: "",
    },
  },
});
