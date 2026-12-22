import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  // On GitHub, failed tests are also shown to people who are not signed in.
  reporter: process.env.GITHUB_ACTIONS ? [["line"], ["github"]] : "line",
  use: { baseURL: "http://127.0.0.1:47620" },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: {
    command: "npx vite --config tests/e2e/app/vite.config.ts",
    url: "http://127.0.0.1:47620",
    reuseExistingServer: true,
  },
});
