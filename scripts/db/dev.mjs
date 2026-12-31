// The local database for development: npm run db:dev
// Its data stays in .postgres/ between runs. Stop it with Ctrl+C.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { embedded, startProblem } from "./embedded.mjs";
import { migrateDatabase } from "./migrate.mjs";

const root = new URL("../../", import.meta.url);
const databaseDir = fileURLToPath(new URL(".postgres", root));
const { server, url, log } = embedded({ databaseDir, port: 5433, persistent: true });
try {
  if (!existsSync(`${databaseDir}/PG_VERSION`)) await server.initialise();
  await server.start();
} catch (error) {
  console.error(`The local database did not start.\n${startProblem(error)}\n${log.slice(-10).join("\n")}`);
  process.exit(1);
}
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  await server.stop();
  process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
try {
  const admin = new pg.Client({ connectionString: url("postgres") });
  await admin.connect();
  const { rowCount } = await admin.query("select 1 from pg_database where datname = 'letsgoo'");
  if (!rowCount) await admin.query("create database letsgoo");
  await admin.end();
  await migrateDatabase(url("letsgoo"));
  const client = new pg.Client({ connectionString: url("letsgoo") });
  await client.connect();
  const { rows } = await client.query("select count(*)::int as places from places");
  if (!rows[0].places) {
    // The same 57 places and photos as the live site.
    for (const file of ["1-places.sql", "2-photos-on-site.sql"])
      await client.query(await readFile(new URL(`supabase/catalog/${file}`, root), "utf8"));
    console.log("Added the Casablanca catalog.");
  }
  await client.end();
  console.log(`The local database is running. Use this in .env.local:\nDATABASE_URL=${url("letsgoo")}`);
} catch (error) {
  console.error(error);
  await stop(1);
}
