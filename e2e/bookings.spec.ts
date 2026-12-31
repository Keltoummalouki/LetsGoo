import { expect, test, type Page } from "@playwright/test";
import { insert, member, newPlace, select } from "./data";
import { signIn } from "./pages";

test.beforeEach(({ context }) =>
  context.route(/^https:\/\/(www\.google\.com\/maps|maps\.)/, (route) => route.abort()),
);
const shift = { open: "10:00", close: "20:00" };
const schedule = Object.fromEntries(
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => [day, shift]),
);
async function venue() {
  const owner = await member();
  const id = crypto.randomUUID();
  await insert("owners", { id, user_id: owner.id, name: "Bowling SARL", email: owner.email });
  const place = await newPlace({ owner_id: id, visit: { schedule }, address: "12 rue du Port", phone: "0522112233" });
  return { owner, place };
}
const newOffer = async (place_id: string, fields = {}) => {
  const offer = {
    id: crypto.randomUUID(),
    place_id,
    name: "Bowling",
    price_per: "person",
    capacity: 4,
    max_people: 4,
    rates: JSON.stringify([{ minutes: 60, price: 80 }, { minutes: 120, price: 140 }]),
    ...fields,
  };
  await insert("booking_offers", offer);
  return offer;
};
// The second day is never today, whatever the time.
const secondDay = (page: Page) => page.getByRole("group", { name: "Which day?" }).getByRole("radio").nth(1);
const time = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });

test("an owner puts an offer online, a guest books it, and the owner cancels", async ({ page, browser }) => {
  const [{ owner, place }, guest] = await Promise.all([venue(), member()]);
  await page.goto(`/account?next=${encodeURIComponent("/business?section=offers&offer=new")}`);
  await signIn(page, owner.email);
  await page.getByLabel("Name of the offer").fill("Bowling lane");
  await page.getByRole("radio", { name: /The group, together/ }).check();
  await page.getByLabel("Groups you can welcome at the same time").fill("2");
  await page.getByLabel("Most people in one group").fill("4");
  await page.getByLabel("Price 1 (MAD)").fill("200");
  await page.getByRole("button", { name: "Add a duration" }).click();
  await page.getByLabel("Duration 2", { exact: true }).selectOption("2 h");
  await page.getByLabel("Price 2 (MAD)").fill("350");
  await page.getByRole("button", { name: "Save this offer" }).click();
  await expect(page.locator(".notice")).toContainText("Your offer is online.");
  await expect(page.getByText("1 h: 200 MAD · 2 h: 350 MAD · per group of up to 4")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.route(/^https:\/\/www\.google\.com\/maps/, (route) => route.abort());
  await visitor.goto(`/places/${place.slug}`);
  await visitor.getByRole("link", { name: "Book a time" }).filter({ visible: true }).click();
  await visitor.getByRole("link", { name: "Sign in to book" }).click();
  await signIn(visitor, guest.email);
  await expect(visitor).toHaveURL(`/places/${place.slug}#book`);
  const more = visitor.getByRole("button", { name: "One person more" });
  for (let i = 0; i < 3; i++) await more.click();
  await expect(visitor.getByText("Counts as 2 groups of up to 4")).toBeVisible();
  await secondDay(visitor).check();
  await time(visitor, "11:00").check();
  await expect(visitor.getByText("400 MAD", { exact: true })).toBeVisible();
  await visitor.getByLabel("Your name").fill("Sara");
  await visitor.getByLabel("Your phone number").fill("0612345678");
  await visitor.getByLabel("Note for the venue").fill("A birthday");
  await visitor.getByRole("button", { name: "Confirm my booking" }).click();
  await expect(visitor.getByRole("heading", { name: `You’re booked at ${place.name}.` })).toBeFocused();
  const [booking] = await select("bookings", { user_id: guest.id });
  expect(booking).toMatchObject({ people: 5, units: 2, price: "400", status: "confirmed" });
  await expect(visitor.getByText(booking.code)).toBeVisible();

  // Both lanes are taken now.
  await visitor.getByRole("button", { name: "Book another time" }).click();
  await secondDay(visitor).check();
  await expect(time(visitor, "11:00")).toBeDisabled();
  await expect(time(visitor, "12:00")).toBeEnabled();

  await page.getByRole("link", { name: "Bookings", exact: true }).click();
  await expect(page.getByText(booking.code)).toBeVisible();
  await expect(page.getByText("A birthday")).toBeVisible();
  await page.getByRole("button", { name: /^Cancel the booking of Sara/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(dialog.getByText("Tell them why.")).toBeVisible();
  await dialog.getByLabel("Your reason").fill("A water leak");
  await dialog.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(page.locator(".notice")).toContainText("Booking cancelled.");
  await expect(page.getByText("No bookings coming up.")).toBeVisible();

  await visitor.goto("/account#bookings");
  await expect(visitor.getByText("The venue cancelled: A water leak")).toBeVisible();
});

test("a guest chooses a duration, then cancels from their account", async ({ page }) => {
  const [{ place }, guest] = await Promise.all([venue(), member()]);
  const offer = await newOffer(place.id);
  await newOffer(place.id, { name: "Billiards", active: false });
  await page.goto(`/account?next=${encodeURIComponent(`/places/${place.slug}#book`)}`);
  await signIn(page, guest.email);
  await expect(page.getByRole("heading", { name: "Bowling" })).toBeVisible();
  await expect(page.getByText("Billiards")).toHaveCount(0);
  await secondDay(page).check();
  await time(page, "19:00").check();
  await expect(page.getByRole("button", { name: "Confirm my booking" })).toBeEnabled();
  // Two hours no longer fit before closing, so the time has to be chosen again.
  await page.getByRole("radio", { name: /^2 h/ }).check();
  await expect(time(page, "18:00")).toBeVisible();
  await expect(time(page, "19:00")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Confirm my booking" })).toBeDisabled();
  await time(page, "18:00").check();
  await page.getByLabel("Your name").fill("Omar");
  await page.getByLabel("Your phone number").fill("0612345678");
  await page.getByRole("button", { name: "Confirm my booking" }).click();
  await page.getByRole("link", { name: "See my bookings" }).click();
  const mine = page.getByRole("region", { name: "Your bookings" });
  await expect(mine).toContainText("18:00–20:00");
  await expect(mine).toContainText("280 MAD at the venue");
  await mine.getByRole("button", { name: /^Cancel your booking/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel my booking" }).click();
  await expect(page.locator(".notice")).toContainText("Booking cancelled.");
  await expect(mine.getByText("Cancelled", { exact: true })).toBeVisible();
  expect(await select("bookings", { offer_id: offer.id })).toMatchObject([{ status: "cancelled", cancelled_by: "guest" }]);
});

test("an owner adds a booking by phone, closes a day, and pauses an offer", async ({ page }) => {
  const { owner, place } = await venue();
  const offer = await newOffer(place.id);
  await page.goto(`/account?next=${encodeURIComponent("/business?section=bookings")}`);
  await signIn(page, owner.email);
  await page.getByRole("button", { name: /^Add a booking/ }).click();
  await secondDay(page).check();
  await time(page, "10:00").check();
  await page.getByLabel("Their name").fill("Walk-in");
  await page.getByRole("button", { name: "Add at 10:00 · 160 MAD" }).click();
  await expect(page.locator(".notice")).toContainText("Booking added.");
  await expect(page.getByRole("heading", { name: /10:00–11:00 · Walk-in/ })).toBeVisible();

  await page.getByRole("link", { name: "Offers", exact: true }).click();
  await expect(page.getByText("1 booking coming up")).toBeVisible();
  const [booking] = await select("bookings", { offer_id: offer.id });
  const day = new Date(booking.starts_at).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "Africa/Casablanca" });
  await page.getByLabel("Closed on").click();
  const target = page.getByRole("button", { name: day, exact: true });
  if (!(await target.count())) await page.getByRole("button", { name: "Next month" }).click();
  await target.click();
  await page.getByRole("button", { name: "Close this day" }).click();
  await expect(page.locator(".notice")).toContainText("1 booking was already made for that day");
  expect(await select("place_closures", { place_id: place.id })).toHaveLength(1);
  await page.getByRole("button", { name: /^Open again on/ }).click();
  await expect(page.locator(".notice")).toContainText("Open again on");

  await page.getByRole("button", { name: "Delete Bowling" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".notice")).toContainText("Pause it instead");
  await page.getByRole("button", { name: "Pause Bowling" }).click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.goto(`/places/${place.slug}`);
  await expect(page.getByRole("heading", { name: "About" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Book a time" })).toHaveCount(0);
});
