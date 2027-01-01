import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, inject, vi } from "vitest";
import { closeDb } from "@/server/db/client";

// Next.js runs this work once it has answered. Here nothing waits for an answer.
vi.mock("next/server", () => ({ after: (work: () => unknown) => void work() }));

// Next.js sets this itself when it starts. Its cookies and redirects need it.
Object.assign(globalThis, { AsyncLocalStorage });

beforeAll(async () => {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Client({ connectionString: `${inject("server")}postgres` });
  await admin.connect();
  await admin.query(`create database ${name} template template_letsgoo`);
  await admin.end();
  Object.assign(process.env, {
    DATABASE_URL: inject("server") + name,
    BETTER_AUTH_URL: "http://localhost:3000",
    BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests",
    AUTH_RATE_LIMIT: "off",
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    RESEND_API_KEY: "",
    EMAIL_FROM: "",
    CRON_SECRET: "only-for-tests-cron",
    NEXT_PUBLIC_SENTRY_DSN: "",
  });
});
afterAll(closeDb);
