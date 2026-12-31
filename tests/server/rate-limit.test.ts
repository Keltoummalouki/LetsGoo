import { expect, test } from "vitest";
import { auth } from "./helpers";

test("guessing passwords quickly is stopped", async () => {
  process.env.AUTH_RATE_LIMIT = "on";
  const guess = (ip: string) =>
    auth(
      "/sign-in/email",
      { email: "someone@example.com", password: "a-wrong-password" },
      { headers: { "x-forwarded-for": ip } },
    );
  const answers = [];
  for (let i = 0; i < 6; i++) answers.push((await guess("203.0.113.7")).status);
  expect(answers[0]).toBe(401);
  expect(answers.at(-1)).toBe(429);
  // Other people are not affected.
  expect((await guess("203.0.113.8")).status).toBe(401);
});
