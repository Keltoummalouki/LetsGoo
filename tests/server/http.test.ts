import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import * as reviewsRoute from "@/app/api/reviews/route";
import { readEnv } from "@/server/env";
import { sendEmail } from "@/server/email";
import { readBody, route } from "@/server/http";
import { call } from "./helpers";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const echo = route((request) => readBody(request, z.unknown()));
const send = (options: { body: unknown; headers?: Record<string, string | null> }) =>
  call(echo, "/x", { method: "POST", ...options });

test("other sites cannot act for a visitor", async () => {
  for (const origin of ["https://evil.example", "http://localhost:3001", "null", null])
    expect((await send({ body: 1, headers: { origin } })).status).toBe(403);
  expect((await send({ body: 1 })).data).toBe(1);
  const elsewhere = { headers: { origin: "https://evil.example" } };
  expect((await call(reviewsRoute.GET, "/api/reviews", elsewhere)).status).toBe(400);
});

test("only reasonable JSON is read", async () => {
  expect((await send({ body: 1, headers: { "content-type": "text/plain" } })).status).toBe(415);
  expect((await send({ body: "x".repeat(100_001) })).status).toBe(413);
  const broken = await echo(
    new Request("http://localhost:3000/x", {
      method: "POST",
      body: "{",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    }),
    { params: Promise.resolve({}) },
  );
  expect(broken.status).toBe(400);
});

test("unexpected failures say nothing about the inside", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failing = route(async () => {
    throw new Error("password=secret");
  });
  const reply = await call(failing, "/x");
  expect(reply.status).toBe(500);
  expect(JSON.stringify(reply.data)).not.toContain("secret");
  expect(log).toHaveBeenCalled();
});

const settings = {
  DATABASE_URL: "postgresql://localhost/x",
  BETTER_AUTH_SECRET: "s".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};
test("missing settings are named, without showing their values", () => {
  expect(readEnv(settings)).toMatchObject(settings);
  const read = (more: Record<string, string>) => () => readEnv({ ...settings, ...more });
  expect(read({ BETTER_AUTH_SECRET: "tooshort" })).toThrow(/BETTER_AUTH_SECRET/);
  expect(read({ BETTER_AUTH_SECRET: "tooshort" })).not.toThrow(/tooshort/);
  expect(read({ GOOGLE_CLIENT_ID: "id" })).toThrow(/GOOGLE_CLIENT_SECRET/);
  expect(read({ RESEND_API_KEY: "key" })).toThrow(/EMAIL_FROM/);
});

const email = { subject: "Hi", preview: "", title: "Hi", text: "", action: "Go", link: "https://x.test/", ignore: "" };
test("a live site without an email service fails instead of printing links", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const print = vi.spyOn(console, "info").mockImplementation(() => {});
  await expect(sendEmail("a@example.com", email)).rejects.toThrow("Email is not set up");
  expect(print).not.toHaveBeenCalled();
});
