import { expect, test, type Page } from "@playwright/test";
import { member, must, newPlace, password, reviewText, server } from "./data";

async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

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
  const { data } = await server().from("favorites").select("place_id").eq("user_id", reader.id);
  expect(data).toEqual([{ place_id: place.id }]);
});

test("a wrong password keeps people on the form, and outside links are ignored", async ({ page }) => {
  const reader = await member();
  await page.goto("/account?next=//evil.example/places");
  await page.getByLabel("Email").fill(reader.email);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid login credentials")).toBeVisible();
  await signIn(page, reader.email);
  await expect(page.getByRole("heading", { name: "You’re in." })).toBeVisible();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/account/);
});

test("Google sign-in opens Google and comes back to the account page", async ({ page }) => {
  // The local Supabase has no Google keys, so stand in for its two answers.
  await page.route("**/auth/v1/settings", (route) =>
    route.fulfill({ json: { external: { google: true } } }),
  );
  await page.route("**/auth/v1/authorize**", (route) => {
    const back = new URL(new URL(route.request().url()).searchParams.get("redirect_to")!);
    expect(back.pathname).toBe("/account");
    back.search = back.hash = "error=access_denied&error_description=Cancelled";
    return route.fulfill({ status: 302, headers: { location: back.href } });
  });
  await page.goto("/account?next=/deals");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Google sign-in didn’t finish.")).toBeVisible();
  await expect(page).toHaveURL(/\/account$/);
  // Signing in another way still returns to the page they came from.
  await signIn(page, (await member()).email);
  await expect(page).toHaveURL("/deals");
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
  await must(server().from("categories").insert({ name: from }));
  const place = await newPlace({ category: from });
  const tile = (name: string) => page.locator(".tiles").getByRole("link", { name, exact: true });
  await page.goto("/");
  await expect(tile(from)).toBeVisible();
  await must(server().from("categories").update({ name: to }).eq("name", from));
  await page.reload();
  await expect(tile(to)).toBeVisible();
  await expect(tile(from)).toHaveCount(0);
  await must(server().from("places").delete().eq("id", place.id));
  await must(server().from("categories").delete().eq("name", to));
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
    if (!response.ok() || !response.url().includes("/rest/v1/place_cards")) return;
    const rows: unknown = await response.json().catch(() => null);
    if (Array.isArray(rows)) sizes.push(rows.length);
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
  await must(
    server()
      .from("favorites")
      .insert(places.map((place) => ({ user_id: reader.id, place_id: place.id }))),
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
  await must(
    server()
      .from("deals")
      .insert(
        Array.from({ length: 13 }, (_, i) => ({
          place_id: place.id,
          title: `Offer ${i}`,
          expires_at: "2099-12-31",
        })),
      ),
  );
  await page.goto("/deals");
  const offers = page.locator(".deal-item");
  await expect(offers).toHaveCount(12);
  await page.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL("/deals?page=2");
  await expect(page.getByText(/^13–\d+ of \d+ offers$/)).toBeFocused();
  await expect(offers.first()).toBeVisible();
  await must(server().from("places").delete().eq("id", place.id));
});

// A city of its own keeps other tests' places out of the answers.
async function newCity() {
  const city = `E2E ${crypto.randomUUID().slice(0, 8)}`;
  const db = server();
  await must(db.from("cities").insert({ name: city }));
  await must(db.from("neighborhoods").insert({ city, name: "Port" }));
  // The city question only appears once there are two cities to choose from.
  await newPlace();
  return {
    add: (fields: Record<string, unknown>) =>
      newPlace({ city, neighborhood: "Port", kid_friendly: true, audience: ["Family"], ...fields }),
    choose: (page: Page) => page.getByRole("combobox", { name: "City", exact: true }).selectOption(city),
    remove: async () => {
      await must(db.from("places").delete().eq("city", city));
      await must(db.from("neighborhoods").delete().eq("city", city));
      await must(db.from("cities").delete().eq("name", city));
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
