// A real PostgreSQL that needs neither Docker nor an installation.
import { createServer } from "node:net";
import EmbeddedPostgres from "embedded-postgres";

export const password = "letsgoo-local";
/** @returns {Promise<number>} */
export const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
// Windows answers with this code when a program misses a DLL.
const missingRuntime = 3221225781;
/** @param {unknown} error */
export const startProblem = (error) =>
  String(error).includes(String(missingRuntime))
    ? "PostgreSQL needs the Microsoft Visual C++ runtime. Install it once with:\n  winget install Microsoft.VCRedist.2015+.x64"
    : String(error ?? "PostgreSQL did not start.");
/** @param {{ databaseDir: string, port: number, persistent: boolean, flags?: string[] }} options */
export function embedded({ databaseDir, port, persistent, flags = [] }) {
  /** @type {string[]} */
  const log = [];
  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    persistent,
    user: "postgres",
    password,
    // The same text rules on every computer.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1", ...flags],
    onLog: (line) => log.push(String(line)),
    onError: (line) => log.push(String(line)),
  });
  /** @param {string} database */
  const url = (database) =>
    `postgresql://postgres:${password}@127.0.0.1:${port}/${database}`;
  return { server, url, log };
}
