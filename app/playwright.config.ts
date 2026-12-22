import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests, against the production build on its own port so they
 * never touch a running `pnpm dev`. `pnpm test:e2e` builds and runs them all;
 * `pnpm test:quick` leaves out the ones that render the 3D store, which need a
 * graphics card (that is what CI runs).
 */
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  // One at a time: each test renders the whole 3D store.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 90_000,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The full browser, not the headless shell: that one has no GPU.
    channel: "chromium",
    launchOptions: { args: process.platform === "darwin" ? ["--use-angle=metal"] : [] },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "server", testMatch: ["server.spec.ts", "games.spec.ts"] },
    { name: "site", testMatch: "site.spec.ts" },
    { name: "store", testIgnore: ["server.spec.ts", "games.spec.ts", "site.spec.ts"] },
  ],
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // Never the real services, whatever .env.local says: no order stored, no email sent.
    env: { DATABASE_URL: "", RESEND_API_KEY: "", ORDER_NOTIFY_TO: "" },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
