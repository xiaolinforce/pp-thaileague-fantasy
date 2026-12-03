import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const host = "127.0.0.1";
const port = 3016;
const baseURL = `http://${host}:${port}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  projects: [
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], browserName: "chromium" },
    },
  ],
  use: {
    baseURL,
    locale: "th-TH",
    trace: "retain-on-failure",
  },
  webServer: {
    command: [
      "node --conditions react-server --require ./scripts/windows-node-user-info-shim.cjs --import tsx ./e2e/prepare.ts",
      `node ./node_modules/next/dist/bin/next dev --webpack -H ${host} -p ${port}`,
    ].join(" && "),
    url: baseURL,
    reuseExistingServer: false,
    timeout: 240_000,
    env: {
      NODE_ENV: "development",
      PP_FANTASY_E2E: "1",
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      AUTH_EMAIL_ENABLED: "false",
      AUTH_GOOGLE_ENABLED: "false",
      NEXT_PUBLIC_SENTRY_DSN: "",
    },
  },
});
