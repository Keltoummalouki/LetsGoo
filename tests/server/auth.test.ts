import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import * as me from "@/app/api/me/route";
import { getDb } from "@/server/db/client";
import { accounts, favorites, sessions, users } from "@/server/db/schema";
import { auth, call, cookieOf, linksSent, member, newPlace, password, signIn } from "./helpers";

const whoami = async (cookie: string) =>
  (await call(me.GET, "/api/me", { as: { cookie } })).data.user;
const userByEmail = async (email: string) =>
  (await getDb().select().from(users).where(eq(users.email, email)))[0];
const follow = (link: string) => auth(new URL(link).pathname.replace("/api/auth", "") + new URL(link).search);

test("a new account opens only after its email is confirmed", async () => {
  const email = "new@example.com";
  const [link] = await linksSent(async () => {
    const reply = await auth("/sign-up/email", { name: "", email, password, termsVersion: "2026-12-30" });
    expect(reply.status).toBe(200);
    expect(await whoami(cookieOf(reply.headers))).toBeNull();
  });
  await linksSent(async () => expect((await signIn(email)).status).toBe(403));
  const confirmed = await follow(link);
  expect(await whoami(cookieOf(confirmed.headers))).toMatchObject({ email, admin: false });
  const user = await userByEmail(email);
  expect(user.termsVersion).toBe("2026-12-30");
  expect(user.lastSignInAt).toBeInstanceOf(Date);
});

test("the confirmation link leads business owners to their business, even when it has expired", async () => {
  const callbackURL = "/account?next=%2Fbusiness";
  const [link] = await linksSent(() =>
    auth("/sign-up/email", { name: "", email: "owner@example.com", password, callbackURL }),
  );
  expect((await follow(link)).headers.get("location")).toBe(callbackURL);
  const broken = await follow(link.replace(/token=[^&]+/, "token=broken"));
  expect(broken.headers.get("location")).toMatch(/^\/account\?next=%2Fbusiness&error=/);
});

test("business owners leave their business name and phone number when they sign up", async () => {
  const email = "venue@example.com";
  const signUp = (fields: object) => auth("/sign-up/email", { name: "", email, password, ...fields });
  for (const phone of ["call me", "------", "0111111111", "+212 6 12"])
    expect((await signUp({ businessName: "Atlas Bowling", phone })).status).toBe(400);
  expect((await signUp({ businessName: " ", phone: "0522 11 22 33" })).status).toBe(400);
  expect(await userByEmail(email)).toBeUndefined();
  const [link] = await linksSent(() => signUp({ businessName: " Atlas Bowling ", phone: "0522 11 22 33" }));
  expect(await whoami(cookieOf((await follow(link)).headers))).toMatchObject({
    business: false,
    business_name: "Atlas Bowling",
    // However it was typed, it is saved with its country code.
    phone: "+212522112233",
  });
});

test("signing up again sends a link that confirms the account with a new password", async () => {
  const email = "again@example.com";
  const signUp = (secret: string) => auth("/sign-up/email", { name: "", email, password: secret });
  await linksSent(() => signUp("chosen-by-a-stranger"));
  let reply, fresh;
  const links = await linksSent(async () => (reply = await signUp(password)));
  expect(links).toHaveLength(1);
  const token = new URL(links[0]).pathname.split("/").at(-1);
  expect((await auth("/reset-password", { newPassword: password, token })).status).toBe(200);
  expect((await userByEmail(email)).emailVerified).toBe(true);
  expect((await signIn(email)).status).toBe(200);
  // Whoever signed up first with this address is locked out.
  expect((await signIn(email, "chosen-by-a-stranger")).status).toBe(401);
  // Once confirmed, the email only points to the sign-in page, and the page still tells nothing.
  expect(await linksSent(() => signUp(password))).toEqual(["http://localhost:3000/account"]);
  await linksSent(async () => (fresh = await auth("/sign-up/email", { name: "", email: "first@example.com", password })));
  expect(Object.keys(reply!.data.user).sort()).toEqual(Object.keys(fresh!.data.user).sort());
  expect(reply!.status).toBe(fresh!.status);
});

test("nobody can make themselves an administrator", async () => {
  await linksSent(() =>
    auth("/sign-up/email", { name: "", email: "sly@example.com", password, role: "admin" }),
  );
  expect((await userByEmail("sly@example.com"))?.role ?? "member").toBe("member");
  const sly = await member();
  await auth("/update-user", { role: "admin", suspendedAt: null }, { as: sly });
  expect((await userByEmail(sly.email)).role).toBe("member");
});

test("passwords are stored as hashes, and wrong ones are refused", async () => {
  const { id, email } = await member();
  const [account] = await getDb().select().from(accounts).where(eq(accounts.userId, id));
  expect(account.password).toBeTruthy();
  expect(account.password).not.toContain(password);
  expect((await signIn(email, "not-the-password")).status).toBe(401);
  // The same answer whether or not the account exists.
  expect((await signIn("nobody@example.com")).status).toBe(401);
});

test("a reset link changes the password once and signs out other devices", async () => {
  const { email, cookie } = await member();
  const [link] = await linksSent(() => auth("/request-password-reset", { email }));
  const token = new URL(link).pathname.split("/").at(-1);
  const newPassword = "another-long-password";
  expect((await auth("/reset-password", { newPassword, token })).status).toBe(200);
  expect(await whoami(cookie)).toBeNull();
  expect((await signIn(email)).status).toBe(401);
  expect((await signIn(email, newPassword)).status).toBe(200);
  expect((await auth("/reset-password", { newPassword: password, token })).status).toBe(400);
});

test("asking for a reset does not reveal who has an account", async () => {
  const { email } = await member();
  let known, unknown;
  await linksSent(async () => (known = await auth("/request-password-reset", { email })));
  const links = await linksSent(
    async () => (unknown = await auth("/request-password-reset", { email: "nobody@example.com" })),
  );
  expect(known!.data).toEqual(unknown!.data);
  expect(links).toEqual([]);
});

test("a suspended account is out at once and cannot come back", async () => {
  const { id, email, cookie } = await member();
  await getDb().update(users).set({ suspendedAt: new Date() }).where(eq(users.id, id));
  expect(await whoami(cookie)).toBeNull();
  expect((await signIn(email)).status).toBe(403);
});

test("members delete their account with their password, with what they saved", async () => {
  const [leaving, place] = await Promise.all([member(), newPlace()]);
  await getDb().insert(favorites).values({ user_id: leaving.id, place_id: place.id });
  expect((await auth("/delete-user", { password: "wrong-password" }, { as: leaving })).status).toBe(400);
  expect(await userByEmail(leaving.email)).toBeDefined();
  expect((await auth("/delete-user", { password }, { as: leaving })).status).toBe(200);
  expect(await userByEmail(leaving.email)).toBeUndefined();
  expect(await getDb().select().from(favorites).where(eq(favorites.user_id, leaving.id))).toEqual([]);
});

test("the administrators' page signs in administrators, and answers others as if the password was wrong", async () => {
  const [admin, reader] = await Promise.all([member({ admin: true }), member()]);
  const enter = (email: string, secret = password) =>
    auth("/sign-in/email", { email, password: secret, callbackURL: "/admin/login" });
  const opened = await enter(admin.email);
  expect(opened.status).toBe(200);
  expect(await whoami(cookieOf(opened.headers))).toMatchObject({ admin: true });

  const count = () => getDb().$count(sessions, eq(sessions.userId, reader.id));
  const before = await count();
  const refused = await enter(reader.email);
  const mistyped = await enter(admin.email, "not-the-password");
  expect(refused.status).toBe(401);
  expect([refused.status, refused.data]).toEqual([mistyped.status, mistyped.data]);
  expect(cookieOf(refused.headers)).not.toContain("session_token");
  expect(await count()).toBe(before);
  // Their own page still works.
  expect((await signIn(reader.email)).status).toBe(200);
});

test("administrators cannot delete themselves by accident", async () => {
  const admin = await member({ admin: true });
  expect((await auth("/delete-user", { password }, { as: admin })).status).toBe(403);
  expect(await userByEmail(admin.email)).toBeDefined();
});
