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
| `src/server/services/` | The rules: `catalog` for visitors, `members` for signed-in people, `bookings` for guests, `business` and `offers` for owners, `admin` and `requests` for administrators |
| `src/server/auth.ts` | Accounts, sessions, suspension and roles (Better Auth) |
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
| `GET /api/business/choices`, `POST /api/business/requests`, `DELETE /api/business/requests/:id` | Members | Ask to manage a place, listed already or new, up to 5 a day |
| `PATCH /api/business/places/:id`, `POST /api/business/photos` | Owners | Change their own place, upload up to 60 photos a day |
| `GET /api/booking-offers/:id/times?minutes=&people=&date=` | Anyone | The days with room, and the times of one day |
| `POST /api/bookings`, `POST /api/bookings/:id/cancel`, `GET /api/me/bookings` | Members | Book, up to 10 a day, cancel until the start, see their own |
| `GET`, `POST /api/business/offers`, `PATCH`, `DELETE /api/business/offers/:id` | Owners | What can be booked at their places |
| `PUT`, `DELETE /api/business/places/:id/closures/:day` | Owners | Days off |
| `GET`, `POST /api/business/bookings`, `POST /api/business/bookings/:id/cancel`, `GET /api/business/offers/:id/times` | Owners | See who is coming, add someone who calls or walks in, cancel with a reason |
| `/api/admin/:resource` | Administrators | `places`, `deals`, `owners`, `categories`, `cities`, `neighborhoods`; read only: `requests`, `reviews`, `reports` |
| `PATCH /api/admin/requests/:id` | Administrators | Approve a business, or refuse it with a reason |
| `PATCH /api/admin/reviews/:id`, `DELETE /api/admin/reviews/:id/reports` | Administrators | Approve or hide a review, dismiss its reports |
| `POST /api/admin/photos` | Administrators | Upload a JPG, PNG or WebP photo up to 4 MB |
| `GET /api/admin/members`, `PATCH`, `DELETE /api/admin/members/:id` | Administrators | Find, suspend or delete members |

Problems come back as `{ "error": { "code", "message", "fields"? } }`.

## Offers and bookings

- An offer (`booking_offers`) has a capacity and one or more durations, each with its price. `price_per` says what uses the capacity: each `person`, or each `group` of up to `max_people` (a lane, a table, a room).
- Times come from the offer's weekly hours, or the opening hours of the place, without the days in `place_closures`. `src/lib/booking.ts` works them out, for 60 days.
- A booking is confirmed at once. It locks the offer row, counts the fullest moment of that time, then saves, so two people cannot take the last place. `tests/server/bookings.test.ts` checks this.
- A booking keeps the name and price it was made with. An offer with bookings can be paused, not deleted, and its place cannot be deleted either.
- Guests can book only while the page is online and its owner has an active account. A suspended owner can still see and cancel bookings.
- Deleting a guest's account cancels their coming bookings and clears their name, phone and note (`drizzle/0005_forget_guest.sql`). An owner's account cannot be deleted while people are still booked.
- The server sends times as Casablanca clock text. Morocco changed its clock rules in September 2026, so a phone with old time zone data would show them an hour off. Keep Node and PostgreSQL up to date for the same reason.

## Business accounts

1. Someone asks to manage a place on `/business`. A `place_requests` row waits for an administrator.
2. Approving it creates their `owners` row, linked to the account by `user_id`, and gives them the place. A new place is added as a draft.
3. Their changes show at once and set `owner_updated_at`. The page says when its business updated it, and the dashboard lists it until an administrator verifies it.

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
5. For Google sign-in, add `<site address>/api/auth/callback/google` as a redirect URI in Google, then set both Google values.
