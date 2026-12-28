import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.STARTER_BASE_URL ?? "http://127.0.0.1:4300";

export default defineConfig({
  testDir: ".",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  // STARTER_E2E_MODE=live tests what is already running at STARTER_BASE_URL, such as `custdctl apps dev`.
  ...(process.env.STARTER_E2E_MODE === "live"
    ? {}
    : {
        webServer: {
          command: "node run-e2e.mjs",
          url: `${baseURL}/healthz`,
          reuseExistingServer: false,
          // The first run installs and builds everything. For Rust that is most of the time.
          timeout: 15 * 60_000,
        },
      }),
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
