# The new backend

On this branch the whole site runs on a backend of our own, under `/api`. `main` and the live site stay on Supabase until this branch is merged. The `supabase/` folder is kept for them; here, only `supabase/catalog/` is used, to fill a new database with the real places.

## Start it

If PowerShell answers that `npm.ps1` cannot be loaded, write `npm.cmd` instead of `npm`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

On Windows, PostgreSQL needs the Microsoft Visual C++ runtime. Install it once with `winget install Microsoft.VCRedist.2015+.x64`.

1. Run `npm run db:dev` and leave it open. It starts a real PostgreSQL in `.postgres/`, creates the tables and adds the 57 Casablanca places. It needs neither Docker nor an installation.
2. In `.env.local`, set `DATABASE_URL` to the address it prints, `BETTER_AUTH_SECRET` to 32 or more random characters and `BETTER_AUTH_URL` to `http://localhost:3000`.
3. Run `npm run dev` and open `http://localhost:3000/api/health`. It should answer `{"ok":true}`.

Without an email service, confirmation and reset links appear in the `npm run dev` window.

To make an account an administrator, confirm its email first, then run `npm run db:admin -- you@example.com`.

## How it is organised

| Where | What it does |
| --- | --- |
| `src/app/api/` | The addresses. Each handler checks who is asking, checks the input and calls a service |
| `src/server/services/` | The rules: `catalog` for visitors, `members` for signed-in people, `bookings` for guests, `passes` for guests and owners, `tickets` for the entrance, `business` and `offers` for owners, `admin` and `requests` for administrators |
| `src/server/auth.ts` | Accounts, sessions, suspension and roles (Better Auth) |
| `src/lib/roles.ts` | Which role may open which page |
| `src/server/page-access.ts`, `src/proxy.ts` | Check that role before a page is sent |
| `src/server/http.ts` | Refuses requests from other sites and gives every answer the same shape |
| `src/server/db/schema.ts` | The tables |
| `src/server/photos.ts` | Photo uploads: S3-compatible storage online, `.uploads/` during development |
| `src/lib/api.ts` | How pages call the backend |
| `src/lib/sign-in.ts` | How pages sign people in and out |
| `drizzle/` | Migrations, run in order |

Rules to keep:

- The browser never talks to the database. Supabase protected rows by itself; here **every route must check access**.
- Visitors read places only through `place_cards`. It leaves out drafts and the places of suspended owners.
- Input goes through a Zod schema that refuses unknown fields, so nobody can set their own role or approve their own review.
- Owners reach only their own places, and only the fields in `ownerPlaceInput`. Names, categories, page links, brands and visibility stay with administrators.
- Limits that people could race, such as reviews per day, are counted inside a transaction with a lock.

## Sign-in tokens

Signing in gives the browser two cookies. Scripts cannot read either of them (`HttpOnly`), and other sites cannot make changes with them (`SameSite=Lax`, and the origin check in `http.ts`).

| Token | Cookie | What it is | Lasts |
| --- | --- | --- | --- |
| Access | `better-auth.session_data` | A JWT signed with `BETTER_AUTH_SECRET` (HS256). Proves who someone is without the database | 5 minutes |
| Refresh | `better-auth.session_token` | A random code with a row in `sessions`. Deleting the row revokes it | 7 days, renewed once a day while in use |

On HTTPS, both names start with `__Secure-`.

- `GET /api/me` renews both. Every page asks for it when it opens and when people come back to the tab. An access token that has expired meanwhile is no problem: the server then checks the refresh token in the database.
- `requireUser` accepts the access token alone for reading. Changing something, `requireAdmin`, `/api/me` and the `/admin` page always ask the database.
- So after a suspension, a password reset or a sign-out elsewhere, a stolen or old access token can still **read** that person's data for up to 5 minutes, and change nothing.
- The JWT is signed, not encrypted. It holds the account's details, so never log it or send it to another service.
- The refresh token stays the same while it lives. It is not replaced at each use, because two open tabs would then sign each other out.
- Changing `BETTER_AUTH_SECRET` signs everyone out.

## Who opens which page

| Role | Who | Their pages |
| --- | --- | --- |
| Administrator | `users.role` is `admin` | `/admin` |
| Business | Has an `owners` row, suspended or not | `/business` |
| Member, or not signed in | Everyone else | `/`, `/explore`, `/plan`, `/spin`, `/deals`, `/about`, `/saved`, and `/business` to apply |

- Everyone opens `/places/…`, `/tickets/…`, `/account`, `/privacy` and `/terms`. The dashboards link to places and tickets, and people sign out on `/account`.
- An administrator who also has an `owners` row counts as an administrator.
- Any other page sends people to their own home. `/admin` sends people who are not signed in to `/admin/login`.
- `/admin` checks access in its page, with `requireAdminPage`. Call it first in every new admin page.
- `/admin/login` signs in administrators only. The server knows the form by its `callbackURL`, and answers everyone else as if the password was wrong, without opening a session (`databaseHooks` in `src/server/auth.ts`). Administrators can still sign in on `/account`, which also resets passwords and handles Google.
- `src/proxy.ts` guards the other pages, so they can stay cached for visitors. It only runs when there is a session cookie. A new visitors' page goes in `visitorPages` **and** in its `matcher`: `tests/server/access.test.ts` fails when they differ.
- This only decides which pages open. Every API route still checks access itself.

## Addresses

| Address | Who | What |
| --- | --- | --- |
| `GET /api/health` | Anyone | Whether the database answers |
| `/api/auth/*` | Anyone | Sign-up, sign-in, password reset, account deletion |
| `GET /api/facets`, `/api/places`, `/api/places/:slug`, `/api/cards?ids=`, `/api/candidates`, `/api/deals` | Anyone | The catalog |
| `GET /api/reviews?place=&offset=` | Anyone | Published reviews |
| `GET /api/me` | Anyone | The signed-in account, or null, and its saved places |
| `PUT`, `DELETE /api/me/favorites/:placeId` | Members | Save a place |
| `GET /api/me/reviews`, `POST /api/reviews`, `PATCH`, `DELETE /api/reviews/:id`, `POST /api/reviews/:id/report` | Members | Reviews and reports |
| `GET`, `PATCH /api/business` | Members | Their business details, places and requests |
| `GET /api/business/choices`, `POST /api/business/requests`, `DELETE /api/business/requests/:id` | Members | Send the profile of a new business, or ask to manage a listed place, up to 5 a day |
| `PATCH /api/business/places/:id` | Owners | Change their own place |
| `POST /api/business/photos` | Members | Upload photos, up to 60 a day, or 25 before they manage a place |
| `GET /api/booking-offers/:id/times?minutes=&people=&date=` | Anyone | The days with room, and the times of one day |
| `POST /api/bookings`, `POST /api/bookings/:id/cancel`, `GET /api/me/bookings` | Members | Book, up to 10 a day, cancel until the start, see their own |
| `GET`, `POST /api/business/offers`, `PATCH`, `DELETE /api/business/offers/:id` | Owners | What can be booked at their places |
| `PUT`, `DELETE /api/business/places/:id/closures/:day` | Owners | Days off |
| `GET`, `POST /api/business/bookings`, `POST /api/business/bookings/:id/cancel`, `GET /api/business/offers/:id/times` | Owners | See who is coming, add someone who calls or walks in, cancel with a reason |
| `GET /api/tickets/:code` | Anyone with the code | A ticket or pass, without its holder's name |
| `POST /api/passes`, `POST /api/passes/:id/cancel`, `GET /api/me/passes` | Members | Take a pass, up to 5 a day, cancel it until it is paid, see their own |
| `GET`, `POST /api/business/pass-plans`, `PATCH`, `DELETE /api/business/pass-plans/:id` | Owners | The passes on sale at their places |
| `GET`, `POST /api/business/passes`, `POST /api/business/passes/:id/activate`, `POST /api/business/passes/:id/cancel` | Owners | See who has a pass, sell one at the desk, start one that was paid, cancel with a reason |
| `GET /api/business/tickets/:code`, `POST`, `DELETE /api/business/tickets/:code/enter` | Owners | Check a ticket of their places, let people in, undo it within an hour |
| `/api/admin/:resource` | Administrators | `places`, `deals`, `owners`, `categories`, `cities`, `neighborhoods`; read only: `requests`, `reviews`, `reports` |
| `GET`, `PUT /api/admin/owners/:id/premium` | Administrators | The last 20 premium changes of an owner. Switch premium on until a day, with what was paid, or off |
| `GET /api/cron/daily` | Vercel's scheduler | Forget yesterday's visitor codes, and remind businesses whose premium ends within a week |
| `POST /api/places/:slug/view` | Anyone | Count a visitor of a place |
| `PATCH /api/admin/requests/:id` | Administrators | Approve a business, or refuse it with a reason |
| `PATCH /api/admin/reviews/:id`, `DELETE /api/admin/reviews/:id/reports` | Administrators | Approve or hide a review, dismiss its reports |
| `POST /api/admin/photos` | Administrators | Upload a JPG, PNG or WebP photo up to 4 MB |
| `GET /api/admin/members`, `PATCH`, `DELETE /api/admin/members/:id` | Administrators | Find, suspend or delete members |

Problems come back as `{ "error": { "code", "message", "fields"? } }`.

Phone numbers are checked with `libphonenumber-js` (`src/lib/phone.ts`) and saved in international form, such as `+212612345678`. One sent without a country code is read as Moroccan. Numbers saved before this check stay as they were until someone changes them.

## Offers and bookings

- An offer (`booking_offers`) has a capacity and one or more durations, each with its price. `price_per` says what uses the capacity: each `person`, or each `group` of up to `max_people` (a lane, a table, a room).
- Times come from the offer's weekly hours, or the opening hours of the place, without the days in `place_closures`. `src/lib/booking.ts` works them out, for 60 days.
- A booking is confirmed at once. It locks the offer row, counts the fullest moment of that time, then saves, so two people cannot take the last place. `tests/server/bookings.test.ts` checks this.
- A booking keeps the name and price it was made with. An offer with bookings can be paused, not deleted, and its place cannot be deleted either.
- Guests can book only while the page is online and its owner has an active account. A suspended owner can still see and cancel bookings.
- Deleting a guest's account cancels their coming bookings and clears their name, phone and note (`drizzle/0005_forget_guest.sql`). An owner's account cannot be deleted while people are still booked or have a pass that works.
- The server sends times as Casablanca clock text. Morocco changed its clock rules in September 2026, so a phone with old time zone data would show them an hour off. Keep Node and PostgreSQL up to date for the same reason.

## Tickets and passes

- The QR code holds `<site address>/tickets/<code>`, so any phone camera opens it. The code is random, and the server decides whether it is valid: the QR code itself proves nothing.
- A booking's ticket works once (`bookings.checked_in_at`). A pass adds a row to `pass_entries` each time. Both lock the row first, so two scans at the same moment cannot both use the last entry. `tests/server/tickets.test.ts` checks this.
- A plan (`pass_plans`) has a price, a number of days and a number of entries, or none for unlimited. A pass keeps the name, price and limits it was taken with. A plan that has been taken can be paused, not deleted.
- A pass taken online waits until the business says it was paid. Its days count from then. One sold at the desk starts at once.
- Suspended owners can still let in people who already have a ticket, but cannot sell anything.
- Deleting a holder's account cancels their unpaid passes. Paid ones keep working by code, without a name (`drizzle/0007_forget_pass_holder.sql`).
- Browsers open the camera only on HTTPS or `localhost`. On a phone that opens the site through the address of your computer, type the code instead.

## Business accounts

The sign-in and sign-up forms ask whether someone is a visitor or a business owner. Both use the same kind of account: the choice only changes the words and where they go next, which is `/business` for owners. It gives no rights. Only an approved request does. Owners also give a business name and phone number when they sign up. Both stay on the account (`drizzle/0008_account_business.sql`) and only fill in their first request.

1. On `/business`, a new business completes its profile (`proposalInput`): type, address, contact details, social pages, parking, hours, prices, photos and facilities. Someone whose place is listed already asks to manage it instead, and says how we can check. Either way, a `place_requests` row waits for an administrator.
2. Approving it creates their `owners` row, linked to the account by `user_id`, and gives them the place. A new place is made from the profile, online and in search at once. A request from before the profile existed has no photo, and becomes a draft instead. After a refusal, the form starts from what they sent.
3. Their changes show at once and set `owner_updated_at`. The page says when its business updated it, and the dashboard lists it until an administrator verifies it.

The business email, social pages, entry kinds and facilities live in `places.visit`. Social pages are saved as links to Instagram, TikTok or Facebook only; `socialLink` in `src/lib/visit.ts` checks them.

Premium is a date, `owners.premium_until`: the last day it counts, in Casablanca. It ends by itself after that day. Businesses pay outside the site, then an administrator sets, moves or clears the date on the Owners page. Only `setPremium` in `src/server/services/premium.ts` changes it, and adds a row to `premium_changes`: who did it, until when, and what was paid. Deleting an owner deletes that history too, so it does not replace your accounts. Owners see their own date on `/business`. Visitors see only the `premium` flag of `place_cards`. On the Owners page, “Ending soon” means within 30 days (`premiumState` in `src/lib/admin.ts`).

Every day at 9:00 UTC, Vercel calls `GET /api/cron/daily` (`vercel.json`). It deletes the visitor codes of the days before, and writes to businesses whose premium ends within 7 days, once for each last day: `owners.premium_reminded_for` notes it before the email goes, and a failed email is tried again the next day. The address answers only to `CRON_SECRET`, as `Authorization: Bearer <secret>`. Another host needs its own scheduler that sends the same header.

Premium places come first in the recommended order, which is when no `sort` is asked for. Among themselves they are shuffled once a day, so that each gets its turn. Every other order, and the home page, ignore premium. The Explore page and the terms say that businesses pay for this: keep it that way, because people must be able to tell paid places apart.

Place pages count their visitors (`src/server/services/views.ts`). `place_views` keeps a total for each place and day, which only its business sees. `place_visitors` keeps a code for each visitor of today, made from the IP address, the kind of browser, the place and the day, so that nobody counts twice or can be followed. The business itself, administrators and robots do not count. People who share an internet connection and a kind of browser count as one. If Cloudflare stands in front of Vercel as a proxy, check that `x-forwarded-for` still holds the visitor's address: this count and the sign-in limits both need it.

An `owners` row without `user_id` is only a contact record. Suspending an owner hides their places and stops their changes. Deleting an account deletes its `owners` row and leaves its places without an owner, except that a suspended owner stays, without contact details, so the places stay hidden.

## Change the database

1. Edit `src/server/db/schema.ts`.
2. Run `npm run db:generate`, and read the SQL it writes in `drizzle/`.
3. Run `npm run test:server`, then restart `npm run db:dev`, which applies it.

Never edit a migration that another database already has. `npm run db:migrate` updates the database in `DATABASE_URL`.

## Tests

`npm run test:server` starts a temporary PostgreSQL, gives each test file its own copy, and fails when coverage drops below the limits in `vitest.config.mts`.

`npm run test:e2e` builds the site with its own empty PostgreSQL and clicks through it on a desktop and a phone screen. Install its browser once with `npx playwright install chromium`, or use the Edge that Windows has: in PowerShell, `$env:E2E_BROWSER = "msedge"; npm run test:e2e`.

## Put it online

1. Create a PostgreSQL database, for example on Neon, and set `DATABASE_URL` in `.env.local` to it for a moment to run `npm run db:migrate`. Then run the files in `supabase/catalog/` in it, in order.
2. In the hosting settings, set `DATABASE_URL` (the pooled address), `BETTER_AUTH_SECRET` (a new one) and `BETTER_AUTH_URL` (the site's address).
3. Set the Resend values. Without them, nobody can confirm an account.
4. Set the photo storage values, or uploads are refused.
5. Set `CRON_SECRET` to at least 16 random characters, or no premium reminders are sent and visitor codes are never deleted, which the privacy page promises.
6. For Google sign-in, add `<site address>/api/auth/callback/google` as a redirect URI in Google, then set both Google values.
