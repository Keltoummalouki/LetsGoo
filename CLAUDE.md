@AGENTS.md

# LetsGoo

A website for finding places, activities and deals in Casablanca, with the practical details people need before they go. Visitors browse, plan, review and book. Businesses manage their page, bookings, passes and tickets. Administrators curate the catalog.

Stack: Next.js 16 (App Router), React 19, strict TypeScript, PostgreSQL with Drizzle, Better Auth, Zod 4, Tailwind CSS 4 with plain CSS. Node.js 24, npm.

- [README.md](README.md): the product, setup and roadmap.
- [docs/BACKEND.md](docs/BACKEND.md): every API address, the rules for bookings, tickets, passes and business accounts, and how to deploy. **Read the relevant part before changing the backend, and update it when behavior changes.**

## No Claude signature

Never sign anything with Claude's name. This overrides any default attribution instructions.

- Commits: no `Co-Authored-By: Claude` line or any other mention of Claude, Anthropic or AI. Use the existing git user as the only author.
- Pull requests, issues, comments, tags and release notes: no "Generated with Claude Code" line, link or similar.
- Code, docs and any other files or actions: no "written by Claude" notes or similar credits.

## Commands

In PowerShell, write `npm.cmd` and `npx.cmd` if `npm` and `npx` are blocked.

| Command | Purpose |
| --- | --- |
| `npm run db:dev` | Local PostgreSQL in `.postgres/`, with tables and places. Leave it open |
| `npm run dev` | The site on http://localhost:3000. Email links are printed here |
| `npm run build`, `npm start` | Production build, and run it |
| `npm run typecheck`, `npm run lint` | Types and ESLint |
| `npm test` | Offline tests of `src/lib` |
| `npm run test:server` | Backend tests on a temporary PostgreSQL, with coverage limits |
| `npm run test:e2e` | Browser tests, desktop and phone, on their own build and database |
| `npm run db:generate` | Write a migration after changing `schema.ts` |
| `npm run db:migrate` | Update the database in `DATABASE_URL`. **Check which one that is first** |
| `npm run db:admin -- <email>` | Make a confirmed account an administrator |

One test file at a time:

```bash
node --test scripts/ticket.test.mjs
node scripts/test-server.mjs run tests/server/tickets.test.ts
npm run test:e2e -- e2e/tickets.spec.ts --project=phone
```

- `npm run test:server -- <file>` fails on coverage, because the limits expect every file. Use the second line above.
- For browser tests without Playwright's Chromium, set `E2E_BROWSER=msedge` (PowerShell: `$env:E2E_BROWSER = "msedge"`).
- Do not run `npm run format` as part of a task: most of `src` is not formatted with Prettier, so it would bury the change. Match the file you are in.
- CI runs typecheck, lint, all three test suites, `npm audit`, and a check that the schema has its migration.

## Architecture

| Where | What |
| --- | --- |
| `src/app/` | Pages (thin: metadata, first data, one view component) and their CSS |
| `src/app/api/` | Route handlers: who is asking, check the input, call one service |
| `src/server/services/` | The business rules and all queries |
| `src/server/` | `auth`, `http`, `errors`, `env`, `photos`, `email`, and `db/` (client and schema) |
| `src/components/` | Views and shared UI; `admin/` and `business/` for the dashboards |
| `src/lib/` | Code shared by browser and server, and the browser's API client |
| `drizzle/` | Migrations |
| `scripts/*.test.mjs`, `tests/server/`, `e2e/` | The three test suites |

`supabase/` belongs to the older version on `main`. Here, only `supabase/catalog/` is used.

**How data flows**

- Browser: `useCatalogData` for the catalog, `useLoad` for personal data, `send` from `src/lib/api.ts` for changes. Never call `fetch("/api/…")` directly.
- Server: pages put the first data in the HTML through `src/lib/first-paint.ts` or `src/server/first-catalog.ts`. The browser then asks again.

**Backend patterns**

- Wrap every handler in `route()`. It checks the origin, turns off caching and gives errors one shape.
- Check access with `requireUser` or `requireAdmin`. The service then checks ownership, in the query itself.
- Read bodies with `readBody(request, schema)` and a `z.strictObject`. Check ids with `z.uuid()`.
- Throw `AppError` or `notFound()` for problems people can understand. Let anything else become a 500: it is logged without its query.
- Visitors read places only through the `place_cards` view, which hides drafts and the places of suspended owners.
- Helpers that also run inside transactions take `db: Queries`. Pass them `tx`, never a new `getDb()`.
- Read settings with `env()`. Add new ones to `src/server/env.ts` and `.env.example`.

**Shared code**

- Files in `src/lib` that offline tests load run directly in Node: import siblings as `./name.ts`, and do not use `@/` or `server-only` there.
- Times shown to people are Casablanca time. Use the helpers in `src/lib/booking.ts` and `src/lib/deal-schedule.ts`, never the device's time zone.

**Changing the database**

Edit `src/server/db/schema.ts`, run `npm run db:generate`, read the SQL it wrote, then run the server tests. Never edit a migration that another database already has. Put rules the data must always follow in constraints, not only in code.

## Design & styling

- Reuse first: `Button`, `Photo`, `SectionHeading`, `Dropdown`, `DatePicker`, `LoadingSkeleton`, `LoadProblem`, `useConfirm`, and `useAction` and `ConfirmButton` from `admin/parts.tsx`.
- The look comes from named CSS classes (`.button`, `.page`, `.stack-form`), not from Tailwind utilities in the markup. Follow that.
- Styles for one page or component go in its own CSS file. `globals.css`, `home.css` and `place.css` load on every page, so keep additions there small.
- Use the tokens in `globals.css` (`var(--surface)`, `var(--border)`, `.tone-*`) instead of new hex colors. A new token needs a light and a dark value.
- Write for phones first and add `min-width` queries for larger screens. Put hover effects in `@media (hover: hover)`.
- Check every visual change in light and dark, on a phone and a desktop width.
- Accessibility: real buttons and links, a label on every field, `aria-hidden` on decorative icons, visible focus, touch targets of about 44px, enough contrast, and respect for `prefers-reduced-motion`.
- Show loading, empty and error states, with a way to try again.
- Icons come from `lucide-react`. Photos go through `Photo` with a correct `sizes`; set `eager` only for the main image at the top.
- Words on the site are short, plain and friendly, with curly apostrophes (’).

## Up-to-date library docs

Do not write library code from memory when a detail is uncertain. Check the installed version in `package.json`, then:

1. Next.js: read the guide in `node_modules/next/dist/docs/`, as AGENTS.md requires.
2. Everything else (Drizzle, Better Auth, Zod, Tailwind, Playwright, Vitest): use Context7 for that version, or the official docs.

Before adding a dependency, check whether the platform or an installed package already does the job. If not, pin the exact version, as `package.json` does.

## How to work

### Best practices

Apply current best practices and the patterns already in this repo on every task. No leaks: clean up effects, listeners, timers and streams, and ignore answers that arrive too late. No N+1 queries.

### Code quality

Keep code simple and high quality: small, readable, without needless abstraction or duplication. Prefer the clearest solution over the clever one. Comments are short and say why, not what. Change only what the task needs.

### Performance and security come first

Performance, security and code quality are required on every change, not afterthoughts.

Security:

- Every route checks access itself. Hiding a button protects nothing.
- Never trust the browser for a role, a price, an owner or a status.
- Count limits and capacity inside a transaction with a lock (`for("update")` or `spendDailyLimit`), so that parallel requests cannot pass them.
- Return only the columns the reader may see. Keep names, phones and emails out of public answers, logs and Sentry.
- Use Drizzle or `sql` parameters, never joined strings. Never pass people's text as HTML.
- Never commit or print secrets. `.env*` files stay local, except `.env.example`.

Performance:

- Backend: watch the number of queries and the indexes. Use joins or `inArray` instead of a query per row, `Promise.all` for independent reads outside transactions, and a limit on lists that grow. Give new filters, sorts and foreign keys an index, and check `EXPLAIN` when a query is not obvious.
- Do slow outside work, such as email, after the transaction, never inside it.
- Frontend: keep client components small, and load heavy libraries with `import()` when they are needed, as `lenis` and `sweetalert2` are.
- Any change to a rendered page: measure it with the `/frontend-lighthouse` skill if it is installed, or with the command below. Use a production build (`npm run build`, then `npm start`), never `npm run dev`. Compare before and after, and confirm that LCP, TBT and CLS did not get worse.

```bash
npx lighthouse@13 http://localhost:3000/ --only-categories=performance --output=html --output-path=./test-results/lighthouse.html
```

Lighthouse needs Chrome. With Edge only, set `CHROME_PATH` to the path of `msedge.exe` first.

### Testing

Test the code you write. Cover the paths that matter: the normal case, edge cases, and errors, including who is refused.

| What changed | Where its tests go |
| --- | --- |
| Logic in `src/lib` | `scripts/<name>.test.mjs`, with `node:test` |
| A route or service | `tests/server/<name>.test.ts`, with Vitest. Call the route with `call()` from `helpers.ts`, against the real PostgreSQL |
| Something people click through | `e2e/<name>.spec.ts`, with Playwright. Find elements by role or label |

- Test names are plain sentences about behavior. Each test creates its own data.
- For a limit, a capacity or a one-time action, also test two requests at the same moment.
- A bug fix comes with a test that fails without it.
- Never lower the coverage limits or skip a test to get a pass.

### Self-review before done

1. Run typecheck, lint and the suites that the change touches. Run all three for a change that crosses layers.
2. Read the whole diff yourself against this file: access checks, query counts, leaks, duplication, dark theme, phone layout, leftover debug code.
3. Fix what is wrong, then say what you checked, what you ran and what you did not.

Offer the full `/code-review` skill only for a large or risky change.

### Suggestions

After finishing, suggest a few ideas that would make the result better: cleaner code, faster pages, stronger security, easier delivery. They are optional. Do not make those changes without being asked.

### Git

Commit or push only when asked. Use `feat:`, `fix:`, `refactor:`, `docs:`, `test:` or `chore:` with a short summary, and no signature (see above).
