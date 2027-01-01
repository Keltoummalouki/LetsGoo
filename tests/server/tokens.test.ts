import { eq } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import * as adminMembers from "@/app/api/admin/members/route";
import * as favorite from "@/app/api/me/favorites/[placeId]/route";
import * as me from "@/app/api/me/route";
import * as ownBookings from "@/app/api/me/bookings/route";
import { getDb } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";
import { auth, call, member, newPlace, signIn } from "./helpers";

const access = "better-auth.session_data";
const refresh = "better-auth.session_token";
const read = async (cookie: string) => (await call(ownBookings.GET, "/x", { as: { cookie } })).status;
const pick = (cookie: string, name: string) => cookie.split("; ").find((one) => one.startsWith(`${name}=`))!;
const parts = (cookie: string) => pick(cookie, access).slice(access.length + 1).split(".");
const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
const revoke = (id: string) => getDb().delete(sessions).where(eq(sessions.userId, id));
const later = (minutes: number) =>
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + minutes * 60_000 });
afterEach(() => void vi.useRealTimers());

test("signing in gives a JWT for five minutes and a refresh token for a week, hidden from scripts", async () => {
  const { email } = await member();
  const { headers, cookie } = await signIn(email);
  const [head, body] = parts(cookie).map((part, i) => (i < 2 ? decode(part) : part));
  expect(head.alg).toBe("HS256");
  expect(body.exp - body.iat).toBe(5 * 60);
  expect(body.user).toMatchObject({ email, role: "member" });
  const sent = headers.getSetCookie();
  for (const [name, age] of [[access, 5 * 60], [refresh, 7 * 24 * 60 * 60]])
    expect(sent.find((one) => one.startsWith(`${name}=`))).toMatch(
      new RegExp(`Max-Age=${age};.*HttpOnly; SameSite=Lax`),
    );
});

test("once revoked, the access token can only read, until it expires", async () => {
  const [{ id, cookie }, place] = await Promise.all([member(), newPlace()]);
  await revoke(id);
  expect(await read(cookie)).toBe(200);
  const save = await call(favorite.PUT, "/x", { method: "PUT", params: { placeId: place.id }, as: { cookie } });
  expect(save.status).toBe(401);
  expect((await call(me.GET, "/api/me", { as: { cookie } })).data.user).toBeNull();
  later(6);
  expect(await read(cookie)).toBe(401);
});

test("an expired access token falls back to the refresh token, until that expires too", async () => {
  const { cookie } = await member();
  later(6);
  expect(await read(cookie)).toBe(200);
  expect(await read(pick(cookie, refresh))).toBe(200);
  later(8 * 24 * 60);
  expect(await read(cookie)).toBe(401);
});

test("the access token does nothing without its own refresh token", async () => {
  const [one, other] = await Promise.all([member(), member()]);
  expect(await read(pick(one.cookie, access))).toBe(401);
  const mixed = `${pick(one.cookie, access)}; ${pick(other.cookie, refresh)}`;
  const reply = await auth("/get-session", undefined, { as: { cookie: mixed } });
  expect(reply.data.user.id).toBe(other.id);
});

test("a changed or unsigned token gives nothing", async () => {
  const { id, cookie } = await member();
  const [head, body, signature] = parts(cookie);
  const claims = decode(body);
  claims.user.role = "admin";
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  await revoke(id);
  for (const forged of [
    [head, encode(claims), signature],
    [encode({ alg: "none" }), encode(claims), ""],
  ])
    expect(await read(`${access}=${forged.join(".")}; ${pick(cookie, refresh)}`)).toBe(401);
});

test("administrators are checked in the database, even to read", async () => {
  const admin = await member({ admin: true });
  const list = async () => (await call(adminMembers.GET, "/api/admin/members", { as: admin })).status;
  expect(await list()).toBe(200);
  await getDb().update(users).set({ role: "member" }).where(eq(users.id, admin.id));
  expect(await list()).toBe(403);
  await revoke(admin.id);
  expect(await list()).toBe(401);
});
