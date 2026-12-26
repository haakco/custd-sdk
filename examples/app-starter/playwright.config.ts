import type { PlaywrightTestConfig } from "@playwright/test";

const baseURL = process.env.STARTER_BASE_URL ?? process.env.APP_BASE_URL ?? "http://127.0.0.1:4300";
const isLiveMode = process.env.STARTER_E2E_MODE === "live";

const config: PlaywrightTestConfig = {
  testDir: "./e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  ...(isLiveMode
    ? {}
    : {
        webServer: {
          command: "node ./e2e/run-e2e.mjs",
          url: `${baseURL}/healthz`,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
        },
      }),
  projects: [
    {
      name: "desktop",
      use: {
        browserName: "chromium",
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: "mobile",
      use: {
        browserName: "chromium",
        viewport: { width: 412, height: 915 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
};

export default config;
