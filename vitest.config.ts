import { defineConfig } from "vitest/config";

// Integration suite runs over HTTP against a live local stack; deliberately independent of the Astro Vite plugins.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
