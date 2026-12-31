// The site that the browser tests visit: its own build and its own empty PostgreSQL.
// Playwright starts and stops it; see playwright.config.ts.
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import pg from "pg";
import { embedded, startProblem } from "./db/embedded.mjs";
import { migrateDatabase } from "./db/migrate.mjs";

const { E2E_DATABASE_PORT, E2E_DATABASE_DIR, DATABASE_URL, PORT } = process.env;
// Left behind when a run is cut short.
await rm(E2E_DATABASE_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
const { server, url, log } = embedded({
  databaseDir: E2E_DATABASE_DIR,
  port: Number(E2E_DATABASE_PORT),
  persistent: true,
  flags: ["-c", "fsync=off", "-c", "synchronous_commit=off"],
});
try {
  await server.initialise();
  await server.start();
} catch (error) {
  console.error(startProblem(error), log.slice(-10).join("\n"));
  process.exit(1);
}
const admin = new pg.Client({ connectionString: url("postgres") });
await admin.connect();
await admin.query("create database e2e");
await admin.end();
await migrateDatabase(DATABASE_URL);
const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();
await client.query(`
  insert into categories values ('Outdoors'), ('Culture'), ('Entertainment');
  insert into cities values ('Rabat');
  insert into neighborhoods (city, name) values
    ('Casablanca', 'Anfa'), ('Casablanca', 'City center'), ('Rabat', 'Agdal'), ('Rabat', 'City center');
`);
await client.end();

const next = (...args) =>
  new Promise((resolve) =>
    spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args], { stdio: "inherit" }).on(
      "exit",
      (code) => resolve(code ?? 1),
    ),
  );
const code = (await next("build")) || (await next("start", "-p", PORT));
await server.stop();
process.exit(code);
