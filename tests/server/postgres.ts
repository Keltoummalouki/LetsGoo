import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { embedded, freePort, startProblem } from "../../scripts/db/embedded.mjs";
import { migrateDatabase } from "../../scripts/db/migrate.mjs";

declare module "vitest" {
  export interface ProvidedContext {
    server: string;
  }
}
// One PostgreSQL for the whole run, with a migrated database that every test file copies.
export default async function setup(project: TestProject) {
  const databaseDir = await mkdtemp(join(tmpdir(), "letsgoo-test-"));
  const { server, url, log } = embedded({
    databaseDir,
    port: await freePort(),
    persistent: true,
    // Losing this data in a crash does not matter, and skipping the disk is faster.
    flags: ["-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "max_connections=200"],
  });
  const teardown = async () => {
    await server.stop();
    await rm(databaseDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  try {
    await server.initialise();
    await server.start();
    const admin = new pg.Client({ connectionString: url("postgres") });
    await admin.connect();
    await admin.query("create database template_letsgoo");
    await admin.end();
    await migrateDatabase(url("template_letsgoo"));
  } catch (error) {
    console.error(log.slice(-20).join("\n"));
    await teardown().catch(() => {});
    throw new Error(startProblem(error), { cause: error });
  }
  project.provide("server", url(""));
  return teardown;
}
