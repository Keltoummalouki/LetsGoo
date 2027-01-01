import "server-only";
import { createHmac } from "node:crypto";
import { getIP } from "better-auth/api";
import { getAuth } from "./auth";
import { env } from "./env";

const robots = /bot|crawl|spider|preview|lighthouse|headless/i;
// The first name that fits wins: Edge also calls itself Chrome, and Chrome calls itself Safari.
const systems = ["Android", "iPhone", "iPad", "Windows", "Mac OS", "Linux"];
const browsers = ["Edg", "OPR", "SamsungBrowser", "Firefox", "FxiOS", "CriOS", "Chrome", "Safari"];

// Who is looking, as far as a count needs it. null for robots and when we cannot tell.
// Only known names of browsers count, so making up new ones does not make new visitors.
export function visitorOf(request: Request) {
  const agent = request.headers.get("user-agent") ?? "";
  const ip = getIP(request, getAuth().options);
  if (!ip || robots.test(agent)) return null;
  const known = (names: string[]) => names.find((name) => agent.includes(name)) ?? "";
  return [ip, known(systems), known(browsers)].join("|");
}
// Another code for every place and every day, so that nobody can be followed from one to the next.
export const visitorCode = (visitor: string, placeId: string, day: string) =>
  createHmac("sha256", env().BETTER_AUTH_SECRET)
    .update(["view", day, placeId, visitor].join("|"))
    .digest("base64url");
