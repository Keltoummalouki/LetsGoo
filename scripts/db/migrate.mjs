// Brings a database up to date: npm run db:migrate
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
/** @param {string} connectionString */
export async function migrateDatabase(connectionString) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
  if (!process.env.DATABASE_URL) {
    console.error("Set DATABASE_URL first. See .env.example.");
    process.exit(1);
  }
  await migrateDatabase(process.env.DATABASE_URL);
  console.log(`${new URL(process.env.DATABASE_URL).host} is up to date.`);
}
