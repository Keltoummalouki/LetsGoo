import assert from "node:assert/strict";
import test from "node:test";
import { bareUrl } from "../src/lib/monitoring.ts";
import { accountHref, destination, forBusiness, safePath } from "../src/lib/return-path.ts";

test("people return to pages of this site only", () => {
  assert.equal(safePath("/places/anfa-park#reviews"), "/places/anfa-park#reviews");
  assert.equal(safePath("/explore?q=a&page=2"), "/explore?q=a&page=2");
  for (const bad of [
    null, "", "places", "https://evil.example", "//evil.example", "/\\evil.example",
    "/\t/evil.example", "/.//evil.example", "javascript:alert(1)", "/account", "/account?next=/x",
  ])
    assert.equal(safePath(bad), "", String(bad));
});
test("sign-in links remember the page unless it is the home page", () => {
  assert.equal(accountHref("/places/a?b=1"), "/account?next=%2Fplaces%2Fa%3Fb%3D1");
  assert.equal(accountHref("/"), "/account");
  assert.equal(accountHref("/account"), "/account");
});
test("business owners go to their business, and visitors to where they were", () => {
  for (const path of ["/business", "/business?section=scan", "/business#x"]) assert.ok(forBusiness(path), path);
  for (const path of ["", "/", "/businesses", "/places/business"]) assert.ok(!forBusiness(path), path);
  assert.equal(destination("", true), "/business");
  assert.equal(destination("/explore?q=a", true), "/business");
  assert.equal(destination("/business?section=scan", true), "/business?section=scan");
  assert.equal(destination("/tickets/ABC", true), "/tickets/ABC");
  assert.equal(destination("", false), "");
  assert.equal(destination("/saved", false), "/saved");
  assert.equal(destination("/business?section=scan", false), "");
});
test("error reports never carry sign-in tokens or searches", () => {
  assert.equal(bareUrl("https://a.test/account#access_token=secret"), "https://a.test/account");
  assert.equal(bareUrl("https://a.test/explore?q=private#x"), "https://a.test/explore");
});
