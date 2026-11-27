import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts", "tests/scenarios/**/*.test.ts"],
    typecheck: {
      enabled: true,
      include: ["packages/*/test/**/*.test.ts", "tests/scenarios/**/*.test.ts"],
      tsconfig: "./tsconfig.test.json",
    },
  },
});
