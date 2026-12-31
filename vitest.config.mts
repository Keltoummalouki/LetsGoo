import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
export default defineConfig({
  resolve: {
    alias: {
      "@": path("./src"),
      // Next.js provides this guard itself. It has nothing to do outside of it.
      "server-only": path("./tests/server/empty.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "./tests/server/postgres.ts",
    setupFiles: "./tests/server/database.ts",
    // Each file has its own database, so files run side by side.
    maxWorkers: 4,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      include: ["src/server/**/*.ts", "src/app/api/**/*.ts"],
      // Table declarations only. The tests above run against the tables themselves.
      exclude: ["src/server/db/schema.ts"],
      reporter: ["text", "html"],
      thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 },
    },
  },
});
