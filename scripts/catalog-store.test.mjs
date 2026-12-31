import assert from "node:assert/strict";
import test from "node:test";
import { hasPassword } from "../src/lib/account.ts";
import { readAuthLink, withoutOutcome } from "../src/lib/auth-link.ts";
import { CatalogStore, signInNotice } from "../src/lib/catalog-store.ts";

const settle = () => new Promise((resolve) => setImmediate(resolve));
const member = (id, admin = false) => ({ id, email: `${id}@example.test`, admin });
const samples = [
  { id: "sample-place", name: "Sample place", category: "Culture", neighborhood: "Anfa", published: true },
];

// Stands in for the server. Each request waits until the test answers it.
function setup(t, { authLink = null, facets = null } = {}) {
  const waiting = [];
  const ask = (what, ...details) =>
    new Promise((resolve, reject) => waiting.push({ what, details, resolve, reject }));
  const store = new CatalogStore(
    {
      open: () => ask("open"),
      account: () => ask("account"),
      save: (id, saved) => ask("save", id, saved),
      list: (name) => ask(name),
    },
    samples,
    authLink,
    facets,
  );
  const stop = store.start();
  t.after(stop);
  const take = (what) => {
    const at = waiting.findIndex((request) => request.what === what);
    assert.notEqual(at, -1, `Expected a request for ${what}`);
    return waiting.splice(at, 1)[0];
  };
  const pending = (what) => waiting.filter((request) => request.what === what).length;
  const signIn = async (user, saved = []) => {
    if (!pending("account")) void store.accountChanged();
    take("account").resolve({ user, saved });
    await settle();
  };
  return { store, stop, take, pending, signIn, state: store.getSnapshot };
}

test("late answers for one account cannot replace another", async (t) => {
  const { store, take, state } = setup(t);
  const first = take("account");
  void store.accountChanged();
  take("account").resolve({ user: member("b"), saved: ["b-place"] });
  await settle();
  const current = state();
  first.resolve({ user: member("a", true), saved: ["a-secret"] });
  await settle();
  assert.equal(state(), current, "a stale answer must not publish anything");
  assert.equal(current.user.id, "b");
  assert.equal(current.admin, false);
  assert.deepEqual(current.saved, ["b-place"]);
});

test("only an administrator loads the dashboard, and signing out clears it", async (t) => {
  const { store, take, pending, signIn, state } = setup(t);
  await signIn(member("b"));
  await store.loadDesk();
  assert.equal(pending("places"), 0);

  await signIn(member("a", true), ["draft"]);
  const answer = (id) => {
    take("places").resolve([{ id }]);
    for (const name of ["deals", "reviews", "reports"]) take(name).resolve([]);
  };
  const loading = store.loadDesk();
  answer("draft");
  await loading;
  assert.equal(state().deskLoading, false);
  assert.deepEqual(state().places, [{ id: "draft" }]);

  const late = store.loadDesk();
  store.signedOut();
  answer("late-draft");
  await late;
  assert.equal(state().user, null);
  assert.equal(state().admin, false);
  for (const list of ["places", "deals", "reviews", "reports", "saved", "pendingSaves"])
    assert.deepEqual(state()[list], [], list);
  assert.equal(state().authLoading, false);
});

test("quick repeated saves send one request, and saving again removes it", async (t) => {
  const { store, take, pending, signIn, state } = setup(t);
  await signIn(member("a"));
  const saving = store.toggleSave("place");
  await store.toggleSave("place");
  assert.equal(pending("save"), 1);
  assert.deepEqual(state().pendingSaves, ["place"]);
  const save = take("save");
  assert.deepEqual(save.details, ["place", true]);
  save.resolve();
  await saving;
  assert.deepEqual(state().saved, ["place"]);
  assert.deepEqual(state().pendingSaves, []);

  const removing = store.toggleSave("place");
  const removal = take("save");
  assert.deepEqual(removal.details, ["place", false]);
  removal.resolve();
  await removing;
  assert.deepEqual(state().saved, []);
});

test("a save from an earlier account changes nothing for the next one", async (t) => {
  const { store, take, signIn, state } = setup(t);
  await signIn(member("a"));
  const oldSave = store.toggleSave("place");
  const oldRequest = take("save");
  await signIn(member("b"));
  const newSave = store.toggleSave("place");
  const current = state();
  oldRequest.reject(new Error("offline"));
  await oldSave;
  assert.equal(state(), current);
  assert.deepEqual(state().pendingSaves, ["place"]);
  take("save").resolve();
  await newSave;
  assert.deepEqual(state().saved, ["place"]);
});

test("a failed save says so and leaves the list as it was", async (t) => {
  const { store, take, signIn, state } = setup(t);
  await signIn(member("a"), ["other"]);
  const saving = store.toggleSave("place");
  take("save").reject(new Error("offline"));
  await saving;
  assert.deepEqual(state().saved, ["other"]);
  assert.match(state().notice, /Couldn’t update/);
});

test("visitors are asked to sign in before saving", async (t) => {
  const { store, pending, signIn, state } = setup(t);
  await signIn(null);
  await store.toggleSave("place");
  assert.equal(state().notice, signInNotice);
  assert.equal(pending("save"), 0);
});

test("a part of the dashboard that fails is named, and the rest stays", async (t) => {
  const { store, take, signIn, state } = setup(t);
  await signIn(member("a", true));
  const loading = store.loadDesk();
  take("places").resolve([{ id: "place" }]);
  take("deals").reject(new Error("offline"));
  take("reviews").resolve([{ id: "review" }]);
  take("reports").resolve([]);
  await loading;
  assert.equal(state().places.length, 1);
  assert.equal(state().reviews.length, 1);
  assert.deepEqual(state().deals, []);
  assert.match(state().catalogError, /load offers\./);
});

test("samples appear only when the catalog cannot be reached", async (t) => {
  const { store, take, state } = setup(t);
  assert.equal(state().catalog, null);
  take("open").reject(new Error("offline"));
  await settle();
  assert.equal(state().demo, true);
  assert.equal(state().catalog.facets[0].neighborhood, "Anfa");
  assert.match(state().catalogError, /sample ideas/);

  const empty = { facets: [] };
  void store.reload();
  take("open").resolve(empty);
  await settle();
  assert.equal(state().catalog, empty, "an empty catalog is not a failure");
  assert.equal(state().demo, false);
  assert.equal(state().catalogError, "");

  void store.reload();
  take("open").reject(new Error("offline"));
  await settle();
  assert.equal(state().catalog, empty, "real places beat samples");
  assert.equal(state().demo, false);
  assert.match(state().catalogError, /refresh/);
});

test("samples never replace real places the server already sent", async (t) => {
  const facets = [{ city: "Casablanca", neighborhood: "Anfa", category: "Culture", places: 1 }];
  const { take, state } = setup(t, { facets });
  take("open").reject(new Error("offline"));
  await settle();
  assert.equal(state().demo, false);
  assert.deepEqual(state().catalog.facets, facets);
});

test("an account that cannot be loaded blocks saves until it is", async (t) => {
  const { store, take, pending, state } = setup(t);
  assert.equal(state().authLoading, true);
  take("account").reject(new Error("offline"));
  await settle();
  assert.equal(state().authLoading, false);
  assert.match(state().accountError, /account access or saved places/);
  await store.toggleSave("place");
  assert.equal(pending("save"), 0);
  void store.retryAccount();
  take("account").resolve({ user: member("a"), saved: ["kept"] });
  await settle();
  assert.equal(state().accountError, "");
  assert.deepEqual(state().saved, ["kept"]);
});

test("coming back to the tab notices a sign-out elsewhere, without a loading screen", async (t) => {
  const { store, take, signIn, state } = setup(t);
  await signIn(member("a"));
  void store.checkAccount();
  assert.equal(state().authLoading, false);
  take("account").reject(new Error("offline"));
  await settle();
  assert.equal(state().user.id, "a");
  assert.equal(state().accountError, "");
  void store.checkAccount();
  take("account").resolve({ user: null, saved: [] });
  await settle();
  assert.equal(state().user, null);
});

test("leaving the page ignores whatever arrives later", async (t) => {
  const { store, stop, take, state } = setup(t);
  let notifications = 0;
  t.after(store.subscribe(() => (notifications += 1)));
  stop();
  const stopped = state();
  take("open").resolve({ facets: [] });
  take("account").resolve({ user: member("a", true), saved: ["late"] });
  await settle();
  assert.equal(state(), stopped);
  assert.equal(notifications, 0);
});

test("a reset link stays open until the password is saved", async (t) => {
  const { store, signIn, state } = setup(t, { authLink: "recovery" });
  await signIn(null);
  assert.equal(state().authLink, "recovery");
  void store.accountChanged();
  assert.equal(state().authLink, null);
});

test("reads how an email link or Google ended, then hides it", () => {
  assert.equal(readAuthLink("?token=t"), "recovery");
  assert.equal(readAuthLink("?error=INVALID_TOKEN"), "invalid");
  assert.equal(readAuthLink("?error=access_denied", true), "google");
  assert.equal(readAuthLink("?error=account_not_linked", true), "unconfirmed");
  assert.equal(readAuthLink("?next=%2Fdeals"), null);
  assert.equal(readAuthLink(""), null);
  assert.equal(withoutOutcome("?token=secret&next=%2Fdeals"), "?next=%2Fdeals");
  assert.equal(withoutOutcome("?error=access_denied"), "");
});

test("only accounts without a password confirm a deletion with Google", () => {
  assert.equal(hasPassword({ providers: ["google"] }), false);
  assert.equal(hasPassword({ providers: ["credential", "google"] }), true);
});
