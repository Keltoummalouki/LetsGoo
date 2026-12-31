# The new backend

This branch replaces Supabase with a backend of our own, step by step. `main` and the live site stay on Supabase until this one is complete.

**Today the pages still use Supabase.** The backend runs beside them under `/api`, with its own database and accounts.

## Start it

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
| `src/server/services/` | The rules: `catalog` for visitors, `members` for signed-in people, `admin` for administrators |
| `src/server/auth.ts` | Accounts, sessions, suspension and roles (Better Auth) |
| `src/server/http.ts` | Refuses requests from other sites and gives every answer the same shape |
| `src/server/db/schema.ts` | The tables |
| `drizzle/` | Migrations, run in order |

Rules to keep:

- The browser never talks to the database. Supabase protected rows by itself; here **every route must check access**.
- Visitors read places only through `place_cards`. It leaves out drafts and the places of suspended owners.
- Input goes through a Zod schema that refuses unknown fields, so nobody can set their own role or approve their own review.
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
| `/api/admin/:resource` | Administrators | `places`, `deals`, `owners`, `categories`, `cities`, `neighborhoods`; read only: `reviews`, `reports` |
| `PATCH /api/admin/reviews/:id` | Administrators | Approve or hide a review |
| `GET /api/admin/members`, `PATCH`, `DELETE /api/admin/members/:id` | Administrators | Find, suspend or delete members |

Problems come back as `{ "error": { "code", "message", "fields"? } }`.

## Change the database

1. Edit `src/server/db/schema.ts`.
2. Run `npm run db:generate`, and read the SQL it writes in `drizzle/`.
3. Run `npm run test:server`, then restart `npm run db:dev`, which applies it.

Never edit a migration that another database already has. `npm run db:migrate` updates the database in `DATABASE_URL`.

## Tests

`npm run test:server` starts a temporary PostgreSQL, gives each test file its own copy, and fails when coverage drops below the limits in `vitest.config.mts`.
