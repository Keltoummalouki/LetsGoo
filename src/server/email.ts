import "server-only";
import { env } from "./env";

export type Email = { to: string; subject: string; text: string; link: string; action: string };

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendEmail({ to, subject, text, link, action }: Email) {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = env();
  if (!key) {
    // Sign-in links are secrets, so a live site must never print them.
    if (process.env.NODE_ENV === "production") throw new Error("Email is not set up.");
    console.info(`\nEmail to ${to}: ${subject}\n${link}\n`);
    return;
  }
  const reply = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      subject,
      text: `${text}\n\n${link}`,
      html: `<p>${escape(text)}</p><p><a href="${escape(link)}">${escape(action)}</a></p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!reply.ok) throw new Error(`The email service answered ${reply.status}.`);
}
