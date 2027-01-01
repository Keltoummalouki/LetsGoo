import assert from "node:assert/strict";
import test from "node:test";
import { canOpen, homeOf, landing, roleOf, visitorPages } from "../src/lib/roles.ts";

const roles = ["admin", "business", "member"];

test("an administrator who also runs a place is an administrator", () => {
  assert.equal(roleOf({ admin: true, business: true }), "admin");
  assert.equal(roleOf({ admin: false, business: true }), "business");
  assert.equal(roleOf({ admin: false, business: false }), "member");
});
test("only members open the visitors' pages", () => {
  for (const path of visitorPages) {
    assert.ok(canOpen("member", path), path);
    assert.ok(!canOpen("business", path), path);
    assert.ok(!canOpen("admin", path), path);
  }
  assert.ok(!canOpen("admin", "/explore?q=a"));
});
test("only administrators open the admin dashboard, sub-pages included", () => {
  for (const path of ["/admin", "/admin?section=users", "/admin#x", "/admin/neighborhoods"])
    assert.deepEqual(roles.filter((role) => canOpen(role, path)), ["admin"], path);
});
test("businesses, and members who apply, open the business page", () => {
  assert.deepEqual(roles.filter((role) => canOpen(role, "/business?section=scan")), ["business", "member"]);
});
test("shared pages are open to every role, and a similar name protects nothing else", () => {
  for (const path of ["/places/a", "/tickets/ABC", "/account", "/privacy", "/terms", "/administrators"])
    assert.deepEqual(roles.filter((role) => canOpen(role, path)), roles, path);
});
test("every role may open its own home, so no one is sent in circles", () => {
  for (const role of roles) assert.ok(canOpen(role, homeOf[role]), role);
});
test("signing in leads to the page asked for, or else to the role's own home", () => {
  assert.equal(landing("admin", "/admin?section=users"), "/admin?section=users");
  assert.equal(landing("admin", "/deals"), "/admin");
  assert.equal(landing("admin", ""), "/admin");
  assert.equal(landing("business", "/tickets/ABC"), "/tickets/ABC");
  assert.equal(landing("business", "/admin"), "/business");
  assert.equal(landing("member", "/saved"), "/saved");
  assert.equal(landing("member", "/admin"), "");
  assert.equal(landing("member", ""), "");
});
