import { expect, test, type Page } from "@playwright/test";
import { insert, member, newPlace, newVenue, password, remove, reviewText, select, update } from "./data";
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
  await expect(page.getByRole("heading", { name: "Complete your business profile." })).toBeVisible();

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
  await expect(page.getByText("then complete your business profile")).toBeVisible();
  await page.getByLabel("Business name").fill("E2E Lanes");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone number").fill("call me");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  const phone = page.getByLabel("Phone number");
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Check the number and its country code.")).toBeVisible();
  // A number with its own code moves the list to its country.
  const country = page.getByLabel("Country calling code");
  await expect(country).toHaveValue("MA");
  await phone.fill("+33 1 23 45 67 89");
  await phone.blur();
  await expect(country).toHaveValue("FR");
  await expect(phone).toHaveValue("01 23 45 67 89");
  await phone.fill("05 22 11 22 33");
  await country.selectOption("MA");
  const sent = page.waitForRequest("**/api/auth/sign-up/email");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  expect((await sent).postDataJSON().callbackURL).toBe("/account?next=%2Fbusiness");
  await expect(page.getByText("Open the link we sent you")).toBeVisible();
  // Choosing it gives no rights: an administrator still has to approve the place.
  expect(await select("users", { email })).toMatchObject([{ role: "member", phone: "+212522112233" }]);

  // What they told us is already there when they complete their profile.
  await update("users", { email_verified: true }, { email });
  await page.goto("/account?next=/business");
  await signIn(page, email);
  await expect(page.getByLabel("Business name")).toHaveValue("E2E Lanes");
  await expect(page.getByLabel("Your phone number")).toHaveCount(0);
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

const visitorPages = ["/", "/explore", "/plan", "/spin", "/deals", "/about", "/saved"];
// Where the server sends someone, without following it.
const sentTo = async (page: Page, path: string) => {
  const reply = await page.request.get(path, { maxRedirects: 0 });
  const { location } = reply.headers();
  return location ? new URL(location, reply.url()).pathname : reply.status();
};

test("the dashboard is closed to members and to people who are not signed in", async ({ page }) => {
  await page.goto("/admin?section=users");
  await expect(page).toHaveURL(`/admin/login?next=${encodeURIComponent("/admin?section=users")}`);
  const reader = await member();
  // Their password is right, but this page is not for them.
  await signIn(page, reader.email);
  await expect(page.getByText("That email or password isn’t right.")).toBeVisible();
  expect((await page.context().cookies()).filter(({ name }) => name.includes("session"))).toEqual([]);
  await page.getByRole("link", { name: "sign in here" }).click();
  await signIn(page, reader.email);
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
  expect(await sentTo(page, "/admin/login")).toBe("/");
  expect(await sentTo(page, "/admin")).toBe("/");
  expect((await page.request.get("/api/admin/places")).status()).toBe(403);
  for (const path of visitorPages) expect(await sentTo(page, path), path).toBe(200);
  // They can still apply there.
  expect(await sentTo(page, "/business")).toBe(200);
});

test("a page renews the access token from the refresh token, and signing out removes both", async ({ page }) => {
  await page.goto("/account");
  await signIn(page, (await member()).email);
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
  const [access, refresh] = ["better-auth.session_data", "better-auth.session_token"];
  const cookie = async (name: string) => (await page.context().cookies()).find((one) => one.name === name);
  expect(await cookie(access)).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect(await cookie(refresh)).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  // As if five minutes had passed.
  await page.context().clearCookies({ name: access });
  await page.reload();
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
  await expect.poll(async () => (await cookie(access))?.value.split(".").length).toBe(3);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
  expect(await cookie(access)).toBeUndefined();
  expect(await cookie(refresh)).toBeUndefined();
});

test("administrators sign in on their own page and go where they were heading", async ({ page }) => {
  const admin = await member({ admin: true });
  await page.goto("/admin?section=users");
  await expect(page.getByRole("heading", { name: "Administrator sign-in" })).toBeVisible();
  // Nothing here leads visitors around.
  await expect(page.getByRole("navigation", { name: /^(Main|Mobile) navigation$/ })).toHaveCount(0);
  await signIn(page, admin.email);
  await expect(page).toHaveURL("/admin?section=users");
  await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible();
  // Already signed in, so there is nothing to ask.
  await page.goto("/admin/login");
  await expect(page).toHaveURL("/admin");

  await page.context().clearCookies();
  await page.goto("/admin/login?next=https://evil.example/admin");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
});

test("an administrator lands on the dashboard and stays out of the visitors' pages", async ({ page }) => {
  const [admin, place] = await Promise.all([member({ admin: true }), newPlace()]);
  await page.goto("/account?next=/deals");
  await signIn(page, admin.email);
  await expect(page).toHaveURL("/admin");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  for (const path of [...visitorPages, "/business"]) expect(await sentTo(page, path), path).toBe("/admin");
  const menu = page.getByRole("navigation", { name: /^(Main|Mobile) navigation$/ }).filter({ visible: true });
  await expect(menu.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Plan" })).toHaveCount(0);
  // Place pages are shared, because the dashboard links to them.
  await page.goto(`/places/${place.slug}`);
  await expect(page.getByRole("heading", { name: place.name })).toBeVisible();

  // Signing out leads to their sign-in page, and opens the visitors' pages again.
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/admin/login");
  await page.getByRole("banner").getByRole("link", { name: "LetsGoo home" }).click();
  await expect(page).toHaveURL("/");
  await menu.getByRole("link", { name: "Plan" }).click();
  await expect(page).toHaveURL("/plan");
});

test("a business lands on its dashboard and stays out of the other pages", async ({ page }) => {
  const { owner, place } = await newVenue();
  await page.goto("/account");
  await signIn(page, owner.email);
  await expect(page).toHaveURL("/business");
  await expect(page.getByRole("link", { name: place.name, exact: true })).toBeVisible();
  for (const path of [...visitorPages, "/admin"]) expect(await sentTo(page, path), path).toBe("/business");
  expect((await page.request.get("/api/admin/places")).status()).toBe(403);
  // The account page stays open, to sign out or delete the account.
  await page.goto("/account");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Need an idea?" })).toHaveCount(0);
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
  await expect(page.getByRole("region", { name: "Your requests" })).toContainText("Not confirmed yet");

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

test("a business completes its profile, is refused once, then confirmed and found in search", async ({ page, browser }) => {
  const [owner, admin] = await Promise.all([member(), member({ admin: true })]);
  const name = `Studio ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/account?next=/business");
  await signIn(page, owner.email);
  const main = page.getByRole("main");
  await expect(main.locator("[aria-current=step]")).toContainText("Complete your profile");
  await main.getByLabel("Business name").fill(name);
  await main.getByLabel("Business type").selectOption("Culture");
  await main.getByLabel("Neighborhood").selectOption("Anfa");
  await main.getByLabel("Address").fill("12 rue du Port");
  // This account was not opened with the business form, so we have no number yet.
  await main.getByLabel("Your phone number").fill("0522 11 22 33");
  await main.getByLabel("Business phone number").fill("0522112233");
  await main.getByLabel("Business email").fill("hello@studio.test");
  await main.getByLabel("Instagram").fill("https://evil.test/studio");
  await main.getByLabel("TikTok").fill("@studio");
  await main.getByLabel("Availability").selectOption("Free");
  await main.getByLabel("Price from, per person").fill("80");
  await main.getByLabel("Bracelet").check();
  await main.getByLabel("Kid-friendly").check();
  await main.getByLabel("Wi-Fi").check();
  await main
    .getByLabel(/Add photos/)
    .setInputFiles(["public/images/hassan-ii-mosque.webp", "public/images/bowling-lanes.jpg"]);
  await expect(main.getByRole("button", { name: "Remove photo 2" })).toBeVisible();
  const send = main.getByRole("button", { name: "Send my profile" });
  // A link to somewhere else is not an Instagram page.
  await send.click();
  await expect(main.getByLabel("Instagram")).toBeFocused();
  await main.getByLabel("Instagram").fill("@studio");
  await send.click();
  await expect(page.locator(".notice")).toContainText("Choose at least one day");
  await main.getByRole("checkbox", { name: "Monday" }).check();
  await send.click();
  await expect(page.getByRole("heading", { name: "Your profile is being checked." })).toBeVisible();
  await expect(main.locator("[aria-current=step]")).toContainText("Our team confirms it");
  await expect(send).toHaveCount(0);

  const desk = await (await browser.newContext()).newPage();
  await desk.goto(`/account?next=${encodeURIComponent("/admin?section=requests")}`);
  await signIn(desk, admin.email);
  const request = desk.getByRole("article").filter({ hasText: name });
  await expect(request).toContainText("From 80 MAD per person");
  await expect(request.getByRole("link", { name: "TikTok" })).toHaveAttribute(
    "href",
    "https://www.tiktok.com/@studio",
  );
  await expect(request.getByRole("link", { name: "Open photo 2" })).toBeVisible();
  await desk.getByRole("button", { name: `Refuse the request for ${name}` }).click();
  await desk.getByLabel(/Why you refuse/).fill("Which floor?");
  await desk.getByRole("button", { name: "Refuse", exact: true }).click();
  await expect(desk.locator(".notice")).toContainText("Request refused.");

  // They correct what they sent, instead of starting again.
  await page.goto("/business");
  await expect(page.getByText("Which floor?")).toBeVisible();
  await expect(main.getByLabel("Business name")).toHaveValue(name);
  await expect(main.getByRole("button", { name: "Remove photo 2" })).toBeVisible();
  await main.getByLabel("Address").fill("12 rue du Port, 2nd floor");
  await main.getByLabel("Your phone number").fill("0522 11 22 33");
  await send.click();
  await expect(page.getByText("Not confirmed yet")).toBeVisible();

  await desk.reload();
  await desk.getByRole("button", { name: `Approve the request for ${name}` }).click();
  await desk.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(desk.locator(".notice")).toContainText("now manages");
  expect(await select("places", { name })).toMatchObject([
    { published: true, address: "12 rue du Port, 2nd floor", phone: "+212522112233", price: "80" },
  ]);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.route(/^https:\/\/www\.google\.com\/maps/, (route) => route.abort());
  await visitor.goto(`/explore?q=${encodeURIComponent(name)}`);
  await visitor.getByRole("link", { name }).first().click();
  await expect(visitor.getByRole("heading", { name: "Facilities" })).toBeVisible();
  await expect(visitor.getByText("Bracelet", { exact: true })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "hello@studio.test" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Instagram" })).toHaveAttribute(
    "href",
    "https://www.instagram.com/studio",
  );

  await page.goto("/business");
  await page.getByRole("link", { name: "Business details" }).click();
  await expect(page.getByText("Not premium")).toBeVisible();
  await page.getByLabel("Contact email").fill("studio@e2e.test");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.locator(".notice")).toContainText("Business details saved.");
  expect(await select("owners", { user_id: owner.id })).toMatchObject([{ email: "studio@e2e.test" }]);
});

test("an administrator switches premium on until a day, and off again", async ({ page, browser }) => {
  const [{ owner, place }, admin] = await Promise.all([newVenue(), member({ admin: true })]);
  await page.goto(`/account?next=${encodeURIComponent("/admin?section=owners")}`);
  await signIn(page, admin.email);
  await page.getByLabel("Search owners").fill(owner.email);
  const row = page.getByRole("article").filter({ hasText: place.name });
  await expect(row).toContainText("Not premium");
  await row.getByRole("button", { name: /^Premium for/ }).click();
  const form = row.getByRole("form");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("Last day of premium").click();
  await form.getByRole("button", { name: "Next month" }).click();
  await form.getByRole("button", { name: /^15 / }).click();
  await form.getByLabel("Amount paid").fill("500");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".notice")).toContainText("is premium until");
  await expect(form).toHaveCount(0);
  await expect(row).toContainText(/Premium until \w+ 15 /);
  await row.getByRole("button", { name: /^Premium for/ }).click();
  const history = row.getByRole("region", { name: "Premium history" });
  await expect(history).toContainText("500 MAD");
  await expect(history).toContainText(admin.email);

  // Visitors see the badge, and why the place comes first.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/explore?q=${encodeURIComponent(place.name)}`);
  await expect(visitor.getByRole("article").filter({ hasText: place.name })).toContainText("Premium");
  await expect(visitor.getByText("Premium places come first.")).toBeVisible();
  const counted = visitor.waitForResponse((reply) => reply.url().endsWith(`/api/places/${place.slug}/view`));
  await visitor.goto(`/places/${place.slug}`);
  await expect(visitor.getByText("Premium", { exact: true })).toBeVisible();
  expect((await counted).status()).toBe(204);

  const desk = await (await browser.newContext()).newPage();
  await desk.goto("/account?next=/business");
  await signIn(desk, owner.email);
  await expect(desk.getByRole("article").filter({ hasText: place.name })).toContainText("1 visitor in the last 30 days");
  await desk.getByRole("link", { name: "Business details" }).click();
  await expect(desk.getByText(/Premium until \w+ 15 /)).toBeVisible();

  // Once the day has passed, it is over without anyone doing anything.
  await update("owners", { premium_until: "2026-01-31", premium_reminded_for: "2026-01-31" }, { user_id: owner.id });
  await desk.reload();
  await expect(desk.getByText("Premium ended on Saturday 31 January 2026")).toBeVisible();
  await page.reload();
  await page.getByLabel("Search owners").fill(owner.email);
  await page.getByRole("combobox", { name: "Premium" }).selectOption("Ending soon");
  await expect(row).toHaveCount(0);
  await page.getByRole("combobox", { name: "Premium" }).selectOption("Premium ended");
  await expect(row).toContainText("Reminder sent");
  // A reminder about an earlier day says nothing about the new one.
  await update("owners", { premium_until: "2099-01-31" }, { user_id: owner.id });
  await page.reload();
  await page.getByLabel("Search owners").fill(owner.email);
  await row.getByRole("button", { name: /^Premium for/ }).click();
  await expect(row).not.toContainText("Reminder sent");
  await form.getByRole("button", { name: "Turn off premium" }).click();
  await expect(row).toContainText("Not premium");
  expect(await select("owners", { user_id: owner.id })).toMatchObject([{ premium_until: null }]);
});
