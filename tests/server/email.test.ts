import { expect, test, vi } from "vitest";
import { sendEmail } from "@/server/email";

test("emails go through the email service, with their text escaped", async () => {
  Object.assign(process.env, { RESEND_API_KEY: "key", EMAIL_FROM: "LetsGoo <hello@example.com>" });
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  const email = { to: "a@example.com", subject: "Hi", text: "<b>", link: "https://x.test/?a=1&b=2", action: "Go" };
  await sendEmail(email);
  const sent = JSON.parse(String(fetch.mock.calls[0][1].body));
  expect(sent).toMatchObject({ from: "LetsGoo <hello@example.com>", to: "a@example.com" });
  expect(sent.html).toContain("&#60;b&#62;");
  expect(sent.html).not.toContain("<b>");
  fetch.mockResolvedValueOnce(new Response("", { status: 500 }));
  await expect(sendEmail(email)).rejects.toThrow("500");
});
