// Runs the backend tests: npm run test:server
// On Windows, Vitest loads itself twice when the folder is opened as c:\ instead of C:\,
// as VS Code terminals often do. Starting it from the folder's real name avoids that.
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = realpathSync
  .native(fileURLToPath(new URL("..", import.meta.url)))
  .replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const vitest = join(root, "node_modules", "vitest", "vitest.mjs");
spawn(process.execPath, [vitest, ...process.argv.slice(2)], { cwd: root, stdio: "inherit" }).on(
  "exit",
  (code) => process.exit(code ?? 1),
);
