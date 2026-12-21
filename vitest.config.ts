import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    // Some tests try many random documents, which takes a while on a busy computer.
    testTimeout: 180_000,
    // Shows the name of a failed test on GitHub, also to people who are not signed in.
    reporters: process.env.GITHUB_ACTIONS ? ["default", "github-actions"] : ["default"],
  },
});
