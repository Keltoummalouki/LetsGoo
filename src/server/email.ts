import "server-only";
import { after } from "next/server";
import { htmlEmail, plainEmail, type Message } from "./email-layout";
import { env } from "./env";

// Sent once the visitor has their answer: waiting would slow it down, and reveal which
// emails have an account.
export const postEmail = (to: string, message: Message) =>
  after(() =>
    sendEmail(to, message).catch((error) => console.error("Email not sent:", error.message)),
  );
export async function sendEmail(to: string, message: Message) {
  const { RESEND_API_KEY: key, EMAIL_FROM: from, BETTER_AUTH_URL: site } = env();
  if (!key) {
    // Sign-in links are secrets, so a live site must never print them.
    if (process.env.NODE_ENV === "production") throw new Error("Email is not set up.");
    console.info(`\nEmail to ${to}: ${message.subject}\n${message.link}\n`);
    return;
  }
  const reply = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      subject: message.subject,
      text: plainEmail(message),
      html: htmlEmail(message, site),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!reply.ok) throw new Error(`The email service answered ${reply.status}.`);
}
