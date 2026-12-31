// Makes an existing account an administrator: npm run db:admin -- you@example.com
import { existsSync } from "node:fs";
import pg from "pg";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL, then run: npm run db:admin -- you@example.com");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rowCount } = await client.query(
  "update users set role = 'admin', updated_at = now() where lower(email) = $1 and email_verified",
  [email],
);
await client.end();
console.log(rowCount ? `${email} is now an administrator.` : "No confirmed account has that email.");
process.exit(rowCount ? 0 : 1);
