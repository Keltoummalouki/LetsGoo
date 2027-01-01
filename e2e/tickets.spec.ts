import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import encodeQR from "qr";
import { insert, member, newVenue, select } from "./data";
import { signIn } from "./pages";

test.beforeEach(({ context }) =>
  context.route(/^https:\/\/(www\.google\.com\/maps|maps\.)/, (route) => route.abort()),
);
const letters = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const newCode = () =>
  [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => letters[byte % letters.length]).join("");
// A booking that starts now.
async function booked() {
  const venue = await newVenue({ address: "12 rue du Port" });
  const offer_id = crypto.randomUUID();
  await insert("booking_offers", {
    id: offer_id, place_id: venue.place.id, name: "Bowling", price_per: "person", capacity: 9, max_people: 9,
    rates: JSON.stringify([{ minutes: 60, price: 80 }]),
  });
  const code = newCode();
  await insert("bookings", {
    code, offer_id, starts_at: new Date(), ends_at: new Date(Date.now() + 3_600_000), people: 3, units: 3,
    offer_name: "Bowling", price: 240, name: "Sara", phone: "0612345678", note: "A birthday",
  });
  return { ...venue, code };
}
// A film of a QR code, for the pretend camera.
async function film(text: string, file: string) {
  const [width, height, scale] = [640, 480, 10];
  const rows = encodeQR(text, "raw", { border: 4 });
  const light = Buffer.alloc(width * height, 235);
  const [left, top] = [(width - rows.length * scale) >> 1, (height - rows.length * scale) >> 1];
  rows.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark)
        for (let line = 0; line < scale; line++) {
          const from = (top + y * scale + line) * width + left + x * scale;
          light.fill(16, from, from + scale);
        }
    }),
  );
  const frame = Buffer.concat([Buffer.from("FRAME\n"), light, Buffer.alloc((width * height) / 2, 128)]);
  await writeFile(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420\n`), ...Array(10).fill(frame)]));
}

test("the camera reads a ticket, which lets people in once", async ({ playwright, baseURL, channel }, info) => {
  const { owner, code } = await booked();
  const file = info.outputPath("ticket.y4m");
  await film(`${baseURL}/tickets/${code}`, file);
  const browser = await playwright.chromium.launch({
    channel,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${file}`],
  });
  try {
    const page = await (await browser.newContext({ baseURL, permissions: ["camera"] })).newPage();
    await page.goto(`/account?next=${encodeURIComponent("/business?section=scan")}`);
    await signIn(page, owner.email);
    await page.getByRole("button", { name: "Scan with the camera" }).click();
    await expect(page.getByText("This ticket is valid.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sara" })).toBeVisible();
    await expect(page.getByText("To take now: 240 MAD")).toBeVisible();
    await expect(page.getByText("A birthday")).toBeVisible();
    await page.getByRole("button", { name: "Let 3 people in" }).click();
    await expect(page.getByText("Welcome in: 3 people.")).toBeVisible();
    // The same ticket again.
    await page.getByRole("button", { name: "Scan the next ticket" }).click();
    await expect(page.getByText(/Already used at/)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Let / })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo the last entry" }).click();
    await expect(page.getByText("This ticket is valid.")).toBeVisible();
  } finally {
    await browser.close();
  }
  expect(await select("bookings", { code })).toMatchObject([{ checked_in_at: null }]);
});

test("a ticket opens without signing in, and its business checks it in from there", async ({ page, browser }) => {
  const { owner, place, code } = await booked();
  await page.goto(`/tickets/${code}`);
  await expect(page.getByRole("img", { name: `QR code of ticket ${code}` })).toBeVisible();
  await expect(page.getByRole("link", { name: place.name })).toBeVisible();
  await expect(page.getByText("Sara")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Check this guest in" })).toHaveCount(0);

  const desk = await (await browser.newContext()).newPage();
  await desk.goto(`/account?next=${encodeURIComponent(`/tickets/${code}`)}`);
  await signIn(desk, owner.email);
  await desk.getByRole("link", { name: "Check this guest in" }).click();
  await desk.getByRole("button", { name: "Let 3 people in" }).click();
  await expect(desk.getByText("Welcome in: 3 people.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Used", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: /^QR code/ })).toHaveCount(0);
  await desk.getByRole("link", { name: "Bookings", exact: true }).click();
  await expect(desk.getByText(/^Came in at/)).toBeVisible();

  await page.goto(`/tickets/${newCode()}`);
  await expect(page.getByText("We couldn’t load this ticket")).toBeVisible();
});

test("a pass is put on sale, taken, paid at the venue and used", async ({ page, browser }) => {
  const [{ owner, place }, guest] = await Promise.all([newVenue(), member()]);
  await insert("booking_offers", {
    id: crypto.randomUUID(), place_id: place.id, name: "Bowling", price_per: "person", capacity: 9, max_people: 9,
    rates: JSON.stringify([{ minutes: 60, price: 80 }]),
  });
  await page.goto(`/account?next=${encodeURIComponent("/business?section=passes&plan=new")}`);
  await signIn(page, owner.email);
  await page.getByLabel("Name of the pass").fill("Ten games");
  await page.getByLabel("Price (MAD)").fill("500");
  await page.getByRole("radio", { name: /^A fixed number/ }).check();
  await page.getByLabel("It lasts, from the day they pay").selectOption("90 days");
  await page.getByRole("button", { name: "Save this pass" }).click();
  await expect(page.locator(".notice")).toContainText("Your pass is on sale.");
  await expect(page.getByText("500 MAD · 10 entries · valid for 90 days")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.route(/^https:\/\/www\.google\.com\/maps/, (route) => route.abort());
  await visitor.goto(`/places/${place.slug}`);
  await visitor.getByRole("link", { name: "Sign in to get the pass Ten games" }).click();
  await signIn(visitor, guest.email);
  // With both bookings and passes, all the tabs must still fit a phone.
  await expect(visitor.getByRole("heading", { name: "Book a time" })).toBeVisible();
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await visitor.getByRole("button", { name: "Get the pass Ten games" }).click();
  await visitor.locator("#passes").getByLabel("Your name").fill("Omar");
  await visitor.locator("#passes").getByLabel("Your phone number").fill("0612345678");
  await visitor.getByRole("button", { name: "Take this pass" }).click();
  await expect(visitor.getByRole("heading", { name: `Your pass for ${place.name} is waiting.` })).toBeFocused();
  await visitor.getByRole("link", { name: "Show my pass" }).click();
  await expect(visitor.getByText("To pay at the venue")).toBeVisible();
  const [{ code }] = await select("passes", { user_id: guest.id });

  await page.getByRole("link", { name: "Scan tickets" }).click();
  await page.getByLabel("Or type the code").fill("not a code");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("This isn’t a LetsGoo ticket.")).toBeVisible();
  await page.getByLabel("Or type the code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("Not paid yet.")).toBeVisible();
  await page.getByRole("button", { name: "They paid 500 MAD: start it" }).click();
  await expect(page.getByText("This ticket is valid.")).toBeVisible();
  await page.getByLabel("People").fill("3");
  await page.getByRole("button", { name: "Let them in" }).click();
  await expect(page.getByText("Welcome in: 3 people.")).toBeVisible();
  await expect(page.getByText(/^7 of 10 entries left/)).toBeVisible();

  await visitor.goto("/account");
  await expect(visitor.getByRole("region", { name: "Your passes" })).toContainText("7 of 10 entries left");

  // One sold at the desk, to someone without an account, then refunded.
  await page.getByRole("link", { name: "Passes", exact: true }).click();
  await page.getByRole("button", { name: "Sell a pass at the desk" }).click();
  await page.getByLabel("Their name").fill("Walk-in");
  await page.getByRole("button", { name: "They paid 500 MAD" }).click();
  await expect(page.getByRole("link", { name: "Open its QR code" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel the pass of Walk-in" }).click();
  await page.getByRole("dialog").getByLabel("Your reason").fill("Refunded");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel the pass" }).click();
  await expect(page.locator(".notice")).toContainText("Pass cancelled.");
  await expect(page.getByRole("heading", { name: "Walk-in" })).toHaveCount(0);
});
