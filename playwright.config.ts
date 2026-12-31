import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The tests bring their own site and PostgreSQL. They never touch another database.
const port = 3100;
const databasePort = 5434;
const site = `http://localhost:${port}`;
process.env.E2E_DATABASE_URL = `postgresql://postgres:letsgoo-local@127.0.0.1:${databasePort}/e2e`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: site,
    trace: "retain-on-failure",
    actionTimeout: 10_000,
    // E2E_BROWSER=msedge uses the Edge that Windows already has.
    channel: process.env.E2E_BROWSER,
  },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "phone", use: devices["Pixel 7"] },
  ],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: `${site}/api/health`,
    timeout: 180_000,
    env: {
      PORT: String(port),
      NEXT_DIST_DIR: ".next-e2e",
      E2E_DATABASE_PORT: String(databasePort),
      E2E_DATABASE_DIR: join(tmpdir(), "letsgoo-e2e"),
      DATABASE_URL: process.env.E2E_DATABASE_URL,
      BETTER_AUTH_URL: site,
      BETTER_AUTH_SECRET: "only-for-the-browser-tests-only-for-the-browser-tests",
      // Every test signs in from the same address.
      AUTH_RATE_LIMIT: "off",
      UPLOADS_DIR: join(tmpdir(), "letsgoo-e2e-uploads"),
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      S3_ENDPOINT: "",
      S3_BUCKET: "",
      S3_ACCESS_KEY_ID: "",
      S3_SECRET_ACCESS_KEY: "",
      NEXT_PUBLIC_PHOTOS_URL: "",
      NEXT_PUBLIC_SENTRY_DSN: "",
    },
  },
});
