import assert from "node:assert/strict";
import test from "node:test";
import { readAuthLink } from "../src/lib/auth-link.ts";
import { hasPassword } from "../src/lib/google-return.ts";
import { CatalogStore } from "../src/lib/catalog-store.ts";

const settle = () => new Promise((resolve) => setImmediate(resolve));
const accountA = { id: "account-a", email: "a@example.test" };
const accountB = { id: "account-b", email: "b@example.test" };
const samples = [
  { id: "sample-place", name: "Sample place", category: "Culture", neighborhood: "Anfa", published: true },
];
const place = (id, published = true) => ({ id, name: id, published });
const ok = (data) => ({ data, error: null });
const failed = () => ({ data: null, error: { message: "Request failed" } });

// A fluent thenable models Supabase requests while letting each test choose
// completion order. Only explicit calls resolve; there is no network or timer.
function fakeSupabase() {
  const requests = [];
  let authCallback;
  let unsubscribed = false;
  const client = {
    auth: {
      onAuthStateChange(callback) {
        authCallback = callback;
        unsubscribed = false;
        return {
          data: {
            subscription: {
              unsubscribe() {
                unsubscribed = true;
                authCallback = undefined;
              },
            },
          },
        };
      },
    },
    from(table) {
      let resolveRequest;
      let rejectRequest;
      const promise = new Promise((resolve, reject) => {
        resolveRequest = resolve;
        rejectRequest = reject;
      });
      const request = {
        table,
        operation: "select",
        filters: [],
        claimed: false,
        resolve: resolveRequest,
        reject: rejectRequest,
        select(columns) {
          this.columns = columns;
          return this;
        },
        order() {
          return this;
        },
        range() {
          return this;
        },
        eq(column, value) {
          this.filters.push([column, value]);
          return this;
        },
        maybeSingle() {
          return this;
        },
        insert(payload) {
          this.operation = "insert";
          this.payload = payload;
          return this;
        },
        delete() {
          this.operation = "delete";
          return this;
        },
        then(onFulfilled, onRejected) {
          return promise.then(onFulfilled, onRejected);
        },
      };
      requests.push(request);
      return request;
    },
  };
  function take(table, operation = "select", userId) {
    const request = requests.find(
      (candidate) =>
        !candidate.claimed &&
        candidate.table === table &&
        candidate.operation === operation &&
        (!userId ||
          candidate.filters.some(
            ([column, value]) => column === "user_id" && value === userId,
          )),
    );
    assert.ok(
      request,
      `Expected ${operation} request for ${table}${userId ? ` / ${userId}` : ""}`,
    );
    request.claimed = true;
    return request;
  }
  return {
    client,
    requests,
    take,
    get unsubscribed() {
      return unsubscribed;
    },
    emit(user, event = user ? "SIGNED_IN" : "SIGNED_OUT") {
      authCallback?.(event, user ? { user } : null);
    },
  };
}

// The public catalog opens once and does not depend on who is signed in.
function setup(t) {
  const fake = fakeSupabase();
  const opens = [];
  const store = new CatalogStore(
    fake.client,
    samples,
    null,
    () => new Promise((resolve, reject) => opens.push({ resolve, reject })),
  );
  const stop = store.start();
  t.after(stop);
  return { fake, store, stop, opens };
}

async function session(fake, user) {
  fake.emit(user);
  await settle();
  return (
    user && {
      admins: fake.take("admins", "select", user.id),
      favorites: fake.take("favorites", "select", user.id),
    }
  );
}

function resolveAccount(batch, { admin = false, saved = [] } = {}) {
  batch.admins.resolve(ok(admin ? { user_id: "admin-user" } : null));
  batch.favorites.resolve(ok(saved.map((place_id) => ({ place_id }))));
}

async function openDesk(fake, store) {
  const loading = store.loadDesk();
  await settle();
  const desk = {
    loading,
    places: fake.take("places"),
    deals: fake.take("deals"),
    reviews: fake.take("reviews"),
    reports: fake.take("review_reports"),
  };
  return desk;
}
function resolveDesk(desk, places) {
  desk.places.resolve(ok(places));
  desk.deals.resolve(ok([]));
  desk.reviews.resolve(ok([]));
  desk.reports.resolve(ok([]));
}

test("late account A responses cannot replace account B", async (t) => {
  const { fake, store } = setup(t);
  const first = await session(fake, accountA);
  await session(fake, null);
  const second = await session(fake, accountB);
  resolveAccount(second, { saved: ["b-place"] });
  await settle();
  const current = store.getSnapshot();

  resolveAccount(first, { admin: true, saved: ["a-secret"] });
  await settle();

  assert.equal(
    store.getSnapshot(),
    current,
    "stale results must not publish a new snapshot",
  );
  assert.equal(current.user.id, accountB.id);
  assert.equal(current.admin, false);
  assert.deepEqual(current.saved, ["b-place"]);
});

test("only an administrator loads the dashboard, and sign-out clears it", async (t) => {
  const { fake, store } = setup(t);
  const member = await session(fake, accountB);
  resolveAccount(member);
  await settle();
  await store.loadDesk();
  assert.equal(fake.requests.some(({ table }) => table === "places"), false);

  const first = await session(fake, accountA);
  resolveAccount(first, { admin: true, saved: ["draft"] });
  await settle();
  const desk = await openDesk(fake, store);
  resolveDesk(desk, [place("draft", false)]);
  await desk.loading;
  assert.equal(store.getSnapshot().deskLoading, false);
  assert.deepEqual(store.getSnapshot().places.map(({ id }) => id), ["draft"]);

  const late = await openDesk(fake, store);
  fake.emit(null);
  resolveDesk(late, [place("late-draft", false)]);
  await late.loading;
  const signedOut = store.getSnapshot();
  assert.equal(signedOut.user, null);
  assert.equal(signedOut.admin, false);
  for (const list of ["places", "deals", "reviews", "reports", "saved", "pendingSaves"])
    assert.deepEqual(signedOut[list], [], list);
  assert.equal(signedOut.authLoading, false);
  assert.equal(signedOut.savedLoading, false);
});

test("rapid duplicate saves issue one write, then a later toggle deletes the saved place", async (t) => {
  const { fake, store } = setup(t);
  const batch = await session(fake, accountA);
  resolveAccount(batch);
  await settle();

  const firstSave = store.toggleSave("public-place");
  await store.toggleSave("public-place");
  const insert = fake.take("favorites", "insert");
  assert.deepEqual(insert.payload, {
    user_id: accountA.id,
    place_id: "public-place",
  });
  assert.equal(
    fake.requests.filter(({ operation }) => operation === "insert").length,
    1,
  );
  assert.deepEqual(store.getSnapshot().pendingSaves, ["public-place"]);
  insert.resolve(ok(null));
  await firstSave;
  assert.deepEqual(store.getSnapshot().saved, ["public-place"]);
  assert.deepEqual(store.getSnapshot().pendingSaves, []);

  const remove = store.toggleSave("public-place");
  const deletion = fake.take("favorites", "delete", accountA.id);
  assert.ok(
    deletion.filters.some(
      ([column, value]) => column === "place_id" && value === "public-place",
    ),
  );
  deletion.resolve(ok(null));
  await remove;
  assert.deepEqual(store.getSnapshot().saved, []);
});

test("an old-session save cannot mutate account B or clear its pending save", async (t) => {
  const { fake, store } = setup(t);
  const first = await session(fake, accountA);
  resolveAccount(first);
  await settle();
  const oldSave = store.toggleSave("public-place");
  const oldWrite = fake.take("favorites", "insert");

  const second = await session(fake, accountB);
  resolveAccount(second);
  await settle();
  const newSave = store.toggleSave("public-place");
  const newWrite = fake.take("favorites", "insert");
  assert.equal(newWrite.payload.user_id, accountB.id);
  const current = store.getSnapshot();

  oldWrite.resolve(failed());
  await oldSave;
  assert.equal(store.getSnapshot(), current);
  assert.deepEqual(store.getSnapshot().pendingSaves, ["public-place"]);
  assert.deepEqual(store.getSnapshot().saved, []);
  assert.equal(store.getSnapshot().notice, "");

  newWrite.resolve(ok(null));
  await newSave;
  assert.deepEqual(store.getSnapshot().saved, ["public-place"]);
  assert.deepEqual(store.getSnapshot().pendingSaves, []);
});

test("a part of the dashboard that fails is named, and the rest stays", async (t) => {
  const { fake, store } = setup(t);
  resolveAccount(await session(fake, accountA), { admin: true });
  await settle();
  const desk = await openDesk(fake, store);
  desk.places.resolve(ok([place("live-place")]));
  desk.deals.resolve(failed());
  desk.reviews.resolve(ok([{ id: "review-1" }]));
  // A database without the reviews migration has no reports table.
  desk.reports.resolve({ data: null, error: { code: "PGRST205", message: "x" } });
  await desk.loading;
  const state = store.getSnapshot();
  assert.deepEqual(state.places.map(({ id }) => id), ["live-place"]);
  assert.equal(state.reviews.length, 1);
  assert.deepEqual(state.deals, []);
  assert.match(state.catalogError, /load offers\./);
});

test("samples appear only when the catalog cannot be reached", async (t) => {
  const { store, opens } = setup(t);
  assert.equal(store.getSnapshot().catalog, null);
  opens[0].reject(new Error("offline"));
  await settle();
  assert.equal(store.getSnapshot().demo, true);
  assert.equal(store.getSnapshot().catalog.facets[0].neighborhood, "Anfa");
  assert.match(store.getSnapshot().catalogError, /sample ideas/);

  const empty = { facets: [] };
  void store.reload();
  opens[1].resolve(empty);
  await settle();
  assert.equal(store.getSnapshot().catalog, empty, "an empty catalog is not a failure");
  assert.equal(store.getSnapshot().demo, false);
  assert.equal(store.getSnapshot().catalogError, "");

  void store.reload();
  opens[2].reject(new Error("offline"));
  await settle();
  assert.equal(store.getSnapshot().catalog, empty, "real places beat samples");
  assert.equal(store.getSnapshot().demo, false);
  assert.match(store.getSnapshot().catalogError, /refresh/);
});

test("samples never replace real places the server already sent", async (t) => {
  const facets = [{ city: "Casablanca", neighborhood: "Anfa", category: "Culture", places: 1 }];
  const store = new CatalogStore(
    fakeSupabase().client,
    samples,
    null,
    () => Promise.reject(new Error("offline")),
    facets,
  );
  t.after(store.start());
  await settle();
  const { catalog, demo, loading, catalogError } = store.getSnapshot();
  assert.equal(demo, false);
  assert.equal(loading, false);
  assert.deepEqual(catalog.facets, facets);
  assert.match(catalogError, /couldn’t refresh/);
});

test("account loading lasts until both reads settle and failed access blocks saves", async (t) => {
  const { fake, store } = setup(t);
  const batch = await session(fake, accountA);
  batch.admins.resolve(failed());
  await settle();
  assert.equal(store.getSnapshot().authLoading, true);
  assert.equal(store.getSnapshot().savedLoading, true);
  await store.toggleSave("public-place");
  assert.equal(
    fake.requests.filter(({ operation }) => operation === "insert").length,
    0,
  );

  batch.favorites.resolve(ok([{ place_id: "existing-favorite" }]));
  await settle();
  assert.equal(store.getSnapshot().authLoading, false);
  assert.equal(store.getSnapshot().savedLoading, false);
  assert.equal(store.getSnapshot().admin, false);
  assert.deepEqual(store.getSnapshot().saved, ["existing-favorite"]);
  assert.match(
    store.getSnapshot().accountError,
    /account access or saved places/,
  );
  await store.toggleSave("public-place");
  assert.equal(
    fake.requests.filter(({ operation }) => operation === "insert").length,
    0,
  );
});

test("cleanup unsubscribes and ignores in-flight catalog and account results", async (t) => {
  const { fake, store, stop, opens } = setup(t);
  const batch = await session(fake, accountA);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });
  t.after(unsubscribe);
  stop();
  assert.equal(fake.unsubscribed, true);
  const stopped = store.getSnapshot();
  opens[0].resolve({ facets: [] });
  resolveAccount(batch, { admin: true, saved: ["late-private"] });
  fake.emit(accountB);
  await settle();
  assert.equal(store.getSnapshot(), stopped);
  assert.equal(notifications, 0);
});

test("reads the outcome of a Supabase email link", () => {
  assert.equal(readAuthLink("#access_token=t&type=recovery"), "recovery");
  assert.equal(readAuthLink("#access_token=t&type=signup"), null);
  assert.equal(
    readAuthLink("#error=access_denied&error_code=otp_expired"),
    "invalid",
  );
  assert.equal(readAuthLink("#main"), null);
  assert.equal(readAuthLink(""), null);
});

test("tells a failed Google sign-in from a failed email link", () => {
  assert.equal(readAuthLink("#error=access_denied", true), "google");
  assert.equal(readAuthLink("#access_token=t", true), null);
  assert.equal(readAuthLink("#access_token=t&type=recovery", true), "recovery");
});

test("only accounts without a password confirm a deletion with Google", () => {
  const having = (providers) => hasPassword({ app_metadata: { providers } });
  assert.equal(having(["google"]), false);
  assert.equal(having(["email", "google"]), true);
  assert.equal(having(["email"]), true);
  assert.equal(having(undefined), true);
});

test("a recovery link stays open until the password is updated", async (t) => {
  const fake = fakeSupabase();
  // The recovery event may fire before the store subscribes.
  const store = new CatalogStore(fake.client, samples, "recovery");
  t.after(store.start());
  fake.emit(accountA, "INITIAL_SESSION");
  assert.equal(store.getSnapshot().authLink, "recovery");
  fake.emit(accountA, "TOKEN_REFRESHED");
  assert.equal(store.getSnapshot().authLink, "recovery");
  fake.emit(accountA, "USER_UPDATED");
  assert.equal(store.getSnapshot().authLink, null);
  fake.emit(accountA, "PASSWORD_RECOVERY");
  assert.equal(store.getSnapshot().authLink, "recovery");
});

test("a recovery prompt never carries over to another account", async (t) => {
  const { fake, store } = setup(t);
  fake.emit(accountA, "PASSWORD_RECOVERY");
  assert.equal(store.getSnapshot().authLink, "recovery");
  fake.emit(null);
  assert.equal(store.getSnapshot().authLink, null);
  fake.emit(accountA, "PASSWORD_RECOVERY");
  fake.emit(accountB);
  assert.equal(store.getSnapshot().authLink, null);
});
