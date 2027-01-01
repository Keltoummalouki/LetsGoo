import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
// A query can run on its own or inside a transaction.
export type Queries = Pick<Db, "select" | "insert" | "update" | "delete" | "execute">;

// next dev reloads modules, and each reload would otherwise open a new pool.
const kept = globalThis as { letsgooPool?: Pool };
let db: Db | undefined;
export function getDb(): Db {
  if (db) return db;
  kept.letsgooPool ??= new Pool({
    connectionString: env().DATABASE_URL,
    max: 10,
    // Scripts and builds end without waiting for idle connections.
    allowExitOnIdle: true,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });
  // An idle connection the host closes must not stop the server.
  if (!kept.letsgooPool.listenerCount("error"))
    kept.letsgooPool.on("error", (error) =>
      console.error("Database connection lost:", error.message),
    );
  return (db = drizzle(kept.letsgooPool, { schema }));
}
export async function closeDb() {
  const pool = kept.letsgooPool;
  db = kept.letsgooPool = undefined;
  await pool?.end();
}
