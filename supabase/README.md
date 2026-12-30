# Database scripts

LetsGoo has two Supabase projects: **dev** for trying things out and **production** for the live site. Both use the same files, so they keep the same structure.

Before you run anything, check the project name at the top of the Supabase dashboard. To see what a project already has, run [`status.sql`](status.sql) in it. It changes nothing.

| Folder or file | Dev | Production | What it does |
| --- | --- | --- | --- |
| `status.sql` | Yes | Yes | Shows which migrations are installed |
| `migrations/` | Yes | Yes | Tables, rules and functions. Run each file once, in name order |
| `catalog/1-places.sql` | Yes | Yes | The 57 real places. Stops if the project already has places |
| `catalog/2-photos-on-site.sql` | Yes | **After deploying** | Uses the photo copies in `public/images/places/` |
| `catalog/undo-photos-on-site.sql` | Yes | Yes | Goes back to the original photo addresses |
| `dev/` | Yes | **Never** | Test places and a catalog reset |
| `seed.sql` | No need | No need | Starter categories for the local Supabase used by the browser tests |
| `archive/` | No | No | Old scripts, already covered by `catalog/1-places.sql` |

## Set up a new project

Run these in the **SQL Editor**, one file at a time:

1. Every file in `migrations/`, in name order.
2. `catalog/1-places.sql`.
3. `catalog/2-photos-on-site.sql`. In production, deploy the site first.
4. In dev only: `dev/mark-as-dev.sql`, then `dev/test-places.sql` if you want extra places to test with.

The files in `dev/` refuse to run in a project that does not have the mark from `mark-as-dev.sql`. Never run that file in production.

To start the dev catalog again, run `dev/reset-catalog.sql`, then steps 2 and 3.

## Change the database

1. Add a new file in `migrations/`, named with the date and time like the others. Do not edit a file that production already has.
2. Add a line for it in `status.sql`.
3. Run it in dev and test the site.
4. Run the same file in production, then deploy the code that needs it.
