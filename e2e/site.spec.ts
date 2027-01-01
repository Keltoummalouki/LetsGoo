import { expect, test, type Page } from "@playwright/test";
import { insert, member, newPlace, password, remove, reviewText, select, update } from "./data";
import { signIn } from "./pages";

// Pages must not wait for Google's servers.
test.beforeEach(({ context }) =>
  context.route(/^https:\/\/(www\.google\.com\/maps|maps\.)/, (route) => route.abort()),
);

test("signing in returns to the place, where it can be saved", async ({ page }) => {
  const [place, reader] = await Promise.all([newPlace(), member()]);
  await page.goto(`/places/${place.slug}`);
  await page.getByRole("button", { name: /^Save/ }).filter({ visible: true }).click();
  const notice = page.locator(".notice");
  await expect(notice).toContainText("Sign in to save places");
  await notice.getByRole("link", { name: "Sign in" }).click();
  await signIn(page, reader.email);
  await expect(page).toHaveURL(`/places/${place.slug}`);

  await page.getByRole("button", { name: /^Save/ }).filter({ visible: true }).click();
  await expect(
    page.getByRole("button", { name: /^(Saved|Unsave)/ }).filter({ visible: true }),
  ).toBeVisible();
  await page.goto("/saved");
  await expect(page.getByRole("link", { name: place.name })).toBeVisible();
  await page.goto("/account");
  await expect(page.getByRole("region", { name: "Your shortlist" })).toContainText(place.name);
  expect(await select("favorites", { user_id: reader.id })).toMatchObject([{ place_id: place.id }]);
});

test("a wrong password keeps people on the form, and outside links are ignored", async ({ page }) => {
  const reader = await member();
  await page.goto("/account?next=//evil.example/places");
  await page.getByLabel("Email").fill(reader.email);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("That email or password isn’t right.")).toBeVisible();
  await signIn(page, reader.email);
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
  await expect(page).toHaveURL(/localhost:\d+\/account/);
});

test("Google sign-in opens Google and comes back to the account page", async ({ page }) => {
  // The tests have no Google keys, so stand in for someone who cancels there.
  await page.route("**/api/auth/sign-in/social", (route) => {
    const { errorCallbackURL } = route.request().postDataJSON();
    return route.fulfill({ json: { url: `${errorCallbackURL}?error=access_denied` } });
  });
  await page.goto("/account?next=/deals");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Google sign-in didn’t finish.")).toBeVisible();
  await expect(page).toHaveURL(/\/account$/);
  // Signing in another way still returns to the page they came from.
  await signIn(page, (await member()).email);
  await expect(page).toHaveURL("/deals");
});

test("Google explains that an unconfirmed account comes first", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", (route) => {
    const { errorCallbackURL } = route.request().postDataJSON();
    return route.fulfill({ json: { url: `${errorCallbackURL}?error=account_not_linked` } });
  });
  await page.goto("/account");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("already has an account that isn’t confirmed")).toBeVisible();
});

test("Google sign-in says so when it is switched off", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Google sign-in isn’t available yet.")).toBeVisible();
});

test("a review waits for approval, then can be reported and hidden", async ({ page, browser }) => {
  const [place, author, reader, admin] = await Promise.all([
    newPlace(),
    member(),
    member(),
    member({ admin: true }),
  ]);
  const text = reviewText();
  const address = `/places/${place.slug}`;
  await page.goto(address);
  await page.getByRole("link", { name: /Sign in to share/ }).click();
  await signIn(page, author.email);
  await expect(page).toHaveURL(`${address}#reviews`);
  await page.getByLabel("Your experience").fill(text);
  await page.getByRole("button", { name: "Send review" }).click();
  await expect(page.locator(".notice")).toContainText("once our team has checked it");
  await expect(page.getByLabel("Your review", { exact: true })).toContainText("Waiting for approval");
  await page.goto("/account");
  const latest = page.getByRole("region", { name: "Your latest reviews" });
  await expect(latest).toContainText(place.name);
  await expect(latest).toContainText("Waiting for approval");

  const open = async (email: string, path: string) => {
    const other = await (await browser.newContext()).newPage();
    await other.goto(`/account?next=${encodeURIComponent(path)}`);
    await signIn(other, email);
    return other;
  };
  const [readerPage, adminPage] = await Promise.all([
    open(reader.email, address),
    open(admin.email, `/admin?section=reviews&status=pending&place=${place.id}`),
  ]);
  await expect(readerPage.getByText("No reviews yet.")).toBeVisible();

  await adminPage.getByRole("button", { name: /^Approve/ }).click();
  await expect(adminPage.locator(".notice")).toContainText("Review published.");
  await readerPage.reload();
  await expect(readerPage.getByText(text)).toBeVisible();

  await readerPage.getByRole("button", { name: /^Report/ }).click();
  await readerPage.getByLabel("What’s wrong with this review?").selectOption("untrue");
  await readerPage.getByRole("button", { name: "Send report" }).click();
  await expect(readerPage.locator(".notice")).toContainText("Our team will look");

  await adminPage.goto(`/admin?section=reviews&status=reported&place=${place.id}`);
  await expect(adminPage.getByText("1 report: Untrue or misleading")).toBeVisible();
  await adminPage.getByRole("button", { name: /^Hide/ }).click();
  await expect(adminPage.locator(".notice")).toContainText("Review hidden");
  await readerPage.reload();
  await expect(readerPage.getByText("No reviews yet.")).toBeVisible();
  await expect(readerPage.getByText(text)).toBeHidden();
});

test("other cities can be browsed, without mixing up their neighborhoods", async ({ page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const [rabat, casablanca] = await Promise.all([
    newPlace({ name: `Rabat ${tag}`, city: "Rabat", neighborhood: "City center" }),
    newPlace({ name: `Casa ${tag}`, neighborhood: "City center" }),
  ]);
  await page.goto(`/explore?q=${tag}`);
  await expect(page.getByRole("link", { name: rabat.name })).toBeVisible();
  await expect(page.getByRole("link", { name: casablanca.name })).toBeVisible();
  await page
    .getByLabel("City or neighborhood")
    .filter({ visible: true })
    .first()
    .selectOption(new URLSearchParams({ city: "Rabat", area: "City center" }).toString());
  await expect(page.getByRole("link", { name: casablanca.name })).toBeHidden();
  await expect(page.getByRole("link", { name: rabat.name })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Explore Rabat");
  await expect(page).toHaveURL(/city=Rabat&area=City\+center/);
});

test("a renamed category leaves no old name behind", async ({ page }) => {
  const from = `E2E old ${crypto.randomUUID().slice(0, 8)}`;
  const to = from.replace("old", "new");
  await insert("categories", { name: from });
  const place = await newPlace({ category: from });
  const tile = (name: string) => page.locator(".tiles").getByRole("link", { name, exact: true });
  await page.goto("/");
  await expect(tile(from)).toBeVisible();
  await update("categories", { name: to }, { name: from });
  await page.reload();
  await expect(tile(to)).toBeVisible();
  await expect(tile(from)).toHaveCount(0);
  await remove("places", { id: place.id });
  await remove("categories", { name: to });
});

test("search runs in the database and pages stay in range", async ({ page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  await Promise.all(
    Array.from({ length: 13 }, (_, i) =>
      newPlace({
        name: `Café ${tag} ${String(i).padStart(2, "0")}`,
        price: i === 12 ? null : i * 10,
      }),
    ),
  );
  const sizes: number[] = [];
  page.on("response", async (response) => {
    if (!response.ok() || !response.url().includes("/api/places?")) return;
    const found = await response.json().catch(() => null);
    if (found) sizes.push(found.items.length);
  });
  await page.goto(`/explore?q=${encodeURIComponent(`${tag} CAFE`)}&sort=price&page=99`);
  const cards = page.locator(".place-card h3");
  await expect(cards).toHaveText([`Café ${tag} 12`]);
  await expect(page.getByText("13–13 of 13 places")).toBeVisible();
  await page.getByRole("link", { name: /Previous/ }).click();
  await expect(cards).toHaveCount(12);
  await expect(cards.first()).toHaveText(`Café ${tag} 00`);
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(12);
  await page.getByLabel("Sort by").selectOption("name");
  await expect(page).toHaveURL(/sort=name/);
});

test("saved places are split into pages, and removing the last one steps back", async ({ page }) => {
  const reader = await member();
  const tag = crypto.randomUUID().slice(0, 8);
  const places = await Promise.all(
    Array.from({ length: 13 }, (_, i) =>
      newPlace({ name: `Saved ${tag} ${String(i).padStart(2, "0")}` }),
    ),
  );
  await insert(
    "favorites",
    ...places.map((place) => ({ user_id: reader.id, place_id: place.id })),
  );
  await page.goto("/account?next=/saved");
  await signIn(page, reader.email);
  await expect(page).toHaveURL("/saved");
  const cards = page.locator(".place-card h3");
  await expect(cards).toHaveCount(12);
  await expect(page.getByText("1–12 of 13 places")).toBeVisible();
  await page.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL("/saved?page=2");
  await expect(cards).toHaveText([`Saved ${tag} 12`]);
  await expect(page.getByText("13–13 of 13 places")).toBeFocused();
  await page.reload();
  await expect(cards).toHaveText([`Saved ${tag} 12`]);
  await page.getByRole("button", { name: `Unsave Saved ${tag} 12` }).click();
  await expect(cards).toHaveCount(12);
  await expect(page.getByRole("navigation", { name: "Result pages" })).toHaveCount(0);
});

test("offers are split into pages", async ({ page }) => {
  const place = await newPlace();
  await insert(
    "deals",
    ...Array.from({ length: 13 }, (_, i) => ({
      place_id: place.id,
      title: `Offer ${i}`,
      expires_at: "2099-12-31",
    })),
  );
  await page.goto("/deals");
  const offers = page.locator(".deal-item");
  await expect(offers).toHaveCount(12);
  await page.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL("/deals?page=2");
  await expect(page.getByText(/^13–\d+ of \d+ offers$/)).toBeFocused();
  await expect(offers.first()).toBeVisible();
  await remove("places", { id: place.id });
});

// A city of its own keeps other tests' places out of the answers.
async function newCity() {
  const city = `E2E ${crypto.randomUUID().slice(0, 8)}`;
  await insert("cities", { name: city });
  await insert("neighborhoods", { city, name: "Port" });
  // The city question only appears once there are two cities to choose from.
  await newPlace();
  return {
    add: (fields: Record<string, unknown>) =>
      newPlace({ city, neighborhood: "Port", kid_friendly: true, audience: ["Family"], ...fields }),
    choose: (page: Page) => page.getByRole("combobox", { name: "City", exact: true }).selectOption(city),
    remove: async () => {
      await remove("places", { city });
      await remove("neighborhoods", { city });
      await remove("cities", { name: city });
    },
  };
}
test("the plan turns answers into three places that fit", async ({ page }) => {
  const town = await newCity();
  const tram = "Tramway · Line: T1 · Station: Port";
  const [best, far, museum] = await Promise.all([
    town.add({ activities: "Bowling, Arcade games", transport: tram, price: 60 }),
    town.add({ activities: "Bowling, Arcade games", transport: "Best reached by car or taxi.", price: 60 }),
    town.add({ activities: "Art exhibitions", transport: tram, price: 60 }),
    town.add({ activities: "Bowling", price: 500 }),
    town.add({ activities: "Bowling", kid_friendly: false }),
    town.add({ activities: "Bowling", audience: ["Friends"] }),
  ]);
  await page.goto("/plan");
  await town.choose(page);
  await page.getByRole("radio", { name: "With family" }).check();
  await page.getByRole("radio", { name: "Yes, with kids" }).check();
  await page.getByRole("checkbox", { name: "Games & fun" }).check();
  await page.getByLabel(/Average age/).fill("20");
  await page.getByLabel(/Budget per person/).fill("150");
  await page.getByRole("radio", { name: "No, tram, bus or taxi" }).check();
  await page.getByRole("button", { name: "Show my 3 places" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your 3 best options");
  await expect(page.locator(".plan-results h3")).toHaveText([best.name, far.name, museum.name]);
  await expect(page.getByText("Tramway · T1 · Port").first()).toBeVisible();
  await expect(page.getByText("Not quite what you feel like")).toHaveCount(1);
  await page.goBack();
  await expect(page.getByLabel(/Budget per person/)).toHaveValue("150");
  await expect(page.getByRole("radio", { name: "Yes, with kids" })).toBeChecked();
  await town.remove();
});
test("the wheel lands on a place that can be opened", async ({ page }) => {
  const town = await newCity();
  const place = await town.add({});
  await page.goto("/spin");
  await town.choose(page);
  await page.getByRole("button", { name: "Spin the wheel" }).click();
  await expect(page.getByRole("status").filter({ hasText: place.name })).toBeVisible({ timeout: 10_000 });
  await page.locator(".landing-card").getByRole("link", { name: place.name }).click();
  await expect(page).toHaveURL(`/places/${place.slug}`);
  await town.remove();
});

test("places are in the page before any script runs", async ({ request }) => {
  const place = await newPlace({ name: `Early ${crypto.randomUUID().slice(0, 8)}` });
  const html = await (await request.get(`/explore?q=${encodeURIComponent(place.name)}`)).text();
  expect(html).toContain(`href="/places/${place.slug}"`);
});

test("other sites cannot embed the pages", async ({ request }) => {
  for (const path of ["/", "/admin", "/account"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  }
  expect((await request.get("/favicon.ico")).status()).toBe(200);
});

test("signing up asks to confirm the email, and signing in waits for it", async ({ page }) => {
  const email = `${crypto.randomUUID()}@e2e.test`;
  await page.goto("/account");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("Salma Idrissi");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("checkbox").check();
  // Nothing is sent until both passwords are the same.
  await page.getByLabel("Confirm password").fill("something-else");
  await expect(page.getByText("These passwords don’t match.")).toBeVisible();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByLabel("Confirm password")).toBeFocused();
  expect(await select("users", { email })).toEqual([]);
  await page.getByLabel("Confirm password").fill(password);
  await expect(page.getByText("The passwords match.")).toBeVisible();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox." })).toBeFocused();
  await expect(page.getByText("Open the link we sent you")).toContainText(email);
  expect(await select("users", { email })).toMatchObject([
    { name: "Salma Idrissi", email_verified: false, role: "member" },
  ]);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await signIn(page, email);
  await expect(page.getByText("Confirm your email first.")).toBeVisible();
});

test("business owners and visitors sign in with their own words and go to their own page", async ({ page }) => {
  const { email } = await member();
  await page.goto("/account?next=/deals");
  await expect(page.getByRole("radio", { name: "Visitor" })).toBeChecked();
  await expect(page.getByText("Sign in to start your next plan.")).toBeVisible();
  await page.getByRole("radio", { name: "Business owner" }).check();
  await expect(page.getByText("Sign in to manage your place.")).toBeVisible();
  await signIn(page, email);
  await expect(page).toHaveURL("/business");
  await expect(page.getByRole("heading", { name: "Find your place" })).toBeVisible();

  // Links for businesses choose it already. Someone who says otherwise stays on their account.
  await page.context().clearCookies();
  await page.goto("/account?next=/business");
  await expect(page.getByRole("radio", { name: "Business owner" })).toBeChecked();
  await page.getByRole("radio", { name: "Visitor" }).check();
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
});

test("a business owner signs up, and the emailed link leads to their business", async ({ page }) => {
  const email = `${crypto.randomUUID()}@e2e.test`;
  await page.goto("/account");
  await page.getByRole("radio", { name: "Business owner" }).check();
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByText("then tell us which place is yours")).toBeVisible();
  await page.getByLabel("Business name").fill("E2E Lanes");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone number").fill("call me");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByText("Enter a phone number.")).toBeVisible();
  await page.getByLabel("Phone number").fill("0522 11 22 33");
  const sent = page.waitForRequest("**/api/auth/sign-up/email");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  expect((await sent).postDataJSON().callbackURL).toBe("/account?next=%2Fbusiness");
  await expect(page.getByText("Open the link we sent you")).toBeVisible();
  // Choosing it gives no rights: an administrator still has to approve the place.
  expect(await select("users", { email })).toMatchObject([{ role: "member" }]);

  // What they told us is already there when they ask for their place.
  await update("users", { email_verified: true }, { email });
  await page.goto(`/account?next=${encodeURIComponent("/business?section=add&place=new")}`);
  await signIn(page, email);
  await expect(page.getByLabel("Business name")).toHaveValue("E2E Lanes");
  await expect(page.getByLabel("Your phone number")).toHaveValue("0522 11 22 33");
});

test("Google keeps the choice of business owner", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", (route) => {
    const { errorCallbackURL } = route.request().postDataJSON();
    return route.fulfill({ json: { url: `${errorCallbackURL}?error=access_denied` } });
  });
  await page.goto("/account");
  await page.getByRole("radio", { name: "Business owner" }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Google sign-in didn’t finish.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Business owner" })).toBeChecked();
  await signIn(page, (await member()).email);
  await expect(page).toHaveURL("/business");
});

test("asking for a reset link says what to do next, whoever asks", async ({ page }) => {
  const email = `${crypto.randomUUID()}@e2e.test`;
  await page.goto("/account");
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox." })).toBeVisible();
  await expect(page.getByText("has an account")).toContainText(`If ${email} has an account`);
  // A typo is easy to correct.
  await page.getByRole("button", { name: "use another email" }).click();
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("a reset link sets a new password, and a used one says so", async ({ page }) => {
  const { id, email } = await member();
  const token = crypto.randomUUID();
  await insert("verifications", {
    identifier: `reset-password:${token}`,
    value: id,
    expires_at: new Date(Date.now() + 60_000),
  });
  const link = `/api/auth/reset-password/${token}?callbackURL=${encodeURIComponent("/account")}`;
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Choose a new password." })).toBeVisible();
  // The token must not stay in the address or the history.
  await expect(page).toHaveURL("/account");
  await page.getByLabel("New password", { exact: true }).fill("another-long-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your new password is saved.")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("another-long-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
  await page.goto(link);
  await expect(page.getByText("That email link is invalid or has expired.")).toBeVisible();
});

test("members delete their account with their password", async ({ page }) => {
  const { id, email } = await member();
  await page.goto("/account");
  await signIn(page, email);
  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Your password").fill("not-the-password");
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(dialog.getByText("That password isn’t right.")).toBeVisible();
  await dialog.getByLabel("Your password").fill(password);
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.locator(".notice")).toContainText("have been deleted");
  await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
  expect(await select("users", { id })).toEqual([]);
});

test("an administrator adds a place with a photo, then hides it", async ({ page }) => {
  const admin = await member({ admin: true });
  const name = `Atelier ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto(`/account?next=${encodeURIComponent("/admin?section=places&edit=new")}`);
  await signIn(page, admin.email);
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel(/Cover photo/).setInputFiles("public/images/hassan-ii-mosque.webp");
  await expect(page.getByLabel("Image URL")).toHaveValue(/^\/uploads\/[0-9a-f-]+\.webp$/);
  await page.getByLabel("description").fill("A small place to paint.");
  await page.getByLabel("tips").fill("Book ahead.");
  await page.getByLabel("Published, visible to visitors").check();
  await page.getByRole("button", { name: "Save place" }).click();
  await expect(page.locator(".notice")).toContainText("Place saved.");
  const [place] = await select("places", { name });
  expect((await page.request.get(place.image)).headers()["content-type"]).toBe("image/webp");
  expect((await page.request.get(`/places/${place.slug}`)).status()).toBe(200);

  await page.getByRole("button", { name: `Unpublish ${name}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(page.locator(".notice")).toContainText(`${name} is hidden.`);
  expect((await page.request.get(`/places/${place.slug}`)).status()).toBe(404);
});

test("the dashboard is closed to members", async ({ page }) => {
  await page.goto("/account?next=/admin");
  await signIn(page, (await member()).email);
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  expect((await page.request.get("/api/admin/places")).status()).toBe(403);
});

test("a business claims its place, is approved, and changes its page", async ({ page, browser }) => {
  const [owner, admin, place] = await Promise.all([member(), member({ admin: true }), newPlace()]);
  await page.goto(`/places/${place.slug}`);
  await page.getByRole("link", { name: "Manage this page" }).click();
  await expect(page.getByRole("heading", { name: "Run a place? Make its page yours." })).toBeVisible();
  await page.getByRole("link", { name: "Sign in to start" }).click();
  await signIn(page, owner.email);
  // Signing in comes back to the same place.
  await expect(page.getByRole("heading", { name: `Manage ${place.name}` })).toBeVisible();
  await page.getByLabel("Business name").fill("E2E Leisure");
  await page.getByLabel("Your phone number").fill("0522 11 22 33");
  await page.getByLabel("How can we check that you run it?").fill("I am the manager.");
  await page.getByRole("button", { name: "Send my request" }).click();
  await expect(page.locator(".notice")).toContainText("Request sent.");
  await expect(page.getByRole("region", { name: "Your requests" })).toContainText("Waiting for our answer");

  const desk = await (await browser.newContext()).newPage();
  await desk.goto(`/account?next=${encodeURIComponent("/admin?section=requests&status=pending")}`);
  await signIn(desk, admin.email);
  await desk.getByRole("button", { name: `Approve the request for ${place.name}` }).click();
  await desk.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(desk.locator(".notice")).toContainText(`E2E Leisure now manages ${place.name}.`);

  await page.goto("/business");
  await page.getByRole("link", { name: `Edit ${place.name}` }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  // Tips are required, and this place has none yet.
  await page.getByLabel("tips").fill("Ask for lane four.");
  await page.getByLabel("description").fill("Ten lanes and a café.");
  await page.getByLabel(/Cover photo/).setInputFiles("public/images/hassan-ii-mosque.webp");
  await page.getByRole("button", { name: "Set weekly schedule" }).click();
  await page.getByRole("checkbox", { name: "Monday" }).check();
  await page.getByLabel("Phone number").fill("0522112233");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".notice")).toContainText("Visitors see your changes now.");
  expect(await select("places", { id: place.id })).toMatchObject([
    { name: place.name, phone: "+212522112233", image: expect.stringMatching(/^\/uploads\//) },
  ]);
  await page.goto(`/places/${place.slug}`);
  await expect(page.getByText("Ten lanes and a café.")).toBeVisible();
  await expect(page.getByText(/Updated by the business on/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Manage this page" })).toHaveCount(0);

  // The administrator sees what changed, and marks it as checked.
  await desk.goto("/admin?section=places&status=owner-changed");
  await desk.getByRole("link", { name: `Edit ${place.name}` }).click();
  await expect(desk.getByText("The owner changed this page on")).toBeVisible();
  await desk.getByLabel("I have verified these details").check();
  await desk.getByRole("button", { name: "Save place" }).click();
  await expect(desk.locator(".notice")).toContainText("Place saved.");
  await page.reload();
  await expect(page.getByText(/Information reviewed/)).toBeVisible();
});

test("a new place is refused with a reason, then approved as a draft", async ({ page, browser }) => {
  const [owner, admin] = await Promise.all([member(), member({ admin: true })]);
  const name = `Studio ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/account?next=/business");
  await signIn(page, owner.email);
  const desk = await (await browser.newContext()).newPage();
  await desk.goto(`/account?next=${encodeURIComponent("/admin?section=requests")}`);
  await signIn(desk, admin.email);
  async function ask() {
    await page.getByLabel("Search by name").fill(name);
    await expect(page.getByText(`We don’t list “${name}” yet.`)).toBeVisible();
    await page.getByRole("link", { name: "My place isn’t listed" }).click();
    await page.getByLabel("Name of the place").fill(name);
    await page.getByLabel("Category").selectOption("Culture");
    await page.getByRole("main").getByLabel("Neighborhood").selectOption("Anfa");
    await page.getByLabel("Address").fill("12 rue du Port");
    await page.getByLabel("Business name").fill("Studio SARL");
    await page.getByLabel("Your phone number").fill("0522 11 22 33");
    await page.getByLabel("How can we check that you run it?").fill("I am the manager.");
    await page.getByRole("button", { name: "Send my request" }).click();
    await expect(page.getByText("Waiting for our answer")).toBeVisible();
    await desk.reload();
  }
  await ask();
  await desk.getByRole("button", { name: `Refuse the request for ${name}` }).click();
  await desk.getByLabel(/Why you refuse/).fill("Send us a work email.");
  await desk.getByRole("button", { name: "Refuse", exact: true }).click();
  await expect(desk.locator(".notice")).toContainText("Request refused.");
  await page.goto("/business");
  await expect(page.getByText("Send us a work email.")).toBeVisible();

  await ask();
  await desk.getByRole("button", { name: `Approve the request for ${name}` }).click();
  await desk.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(desk.locator(".notice")).toContainText("now manages");
  await page.goto("/business");
  await expect(page.getByText("Not online yet")).toBeVisible();
  await expect(page.getByText("Still missing: a photo, a description")).toBeVisible();
  expect(await select("places", { name })).toMatchObject([{ published: false, address: "12 rue du Port" }]);

  await page.getByRole("link", { name: "Business details" }).click();
  await page.getByLabel("Contact email").fill("studio@e2e.test");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.locator(".notice")).toContainText("Business details saved.");
  expect(await select("owners", { user_id: owner.id })).toMatchObject([{ email: "studio@e2e.test" }]);
});
