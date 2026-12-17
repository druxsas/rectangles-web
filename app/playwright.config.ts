import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests, against the production build on its own port so they
 * never touch a running `pnpm dev`. `pnpm test:e2e` builds and runs them.
 */
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  // One at a time: each test renders the whole 3D store.
  workers: 1,
  timeout: 90_000,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The full browser, not the headless shell: that one has no GPU.
    channel: "chromium",
    launchOptions: { args: process.platform === "darwin" ? ["--use-angle=metal"] : [] },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
