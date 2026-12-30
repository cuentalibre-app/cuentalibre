/*
 * End-to-end tests: they open the built app in a browser.
 *
 *   pnpm --filter @cuentalibre/e2e e2e                                          the build in apps/web/dist
 *   E2E_URL=https://app.cuentalibre.es pnpm --filter @cuentalibre/e2e e2e       what is published there
 *
 * CI runs them on every pull request, and the promotion on production. Against a published address
 * only tests/smoke runs, so no test can write to real data.
 */
import { defineConfig, devices } from "@playwright/test";
import { published } from "./support/env";

const PORT = 4173;

export default defineConfig({
  testDir: published ? "tests/smoke" : "tests",
  globalSetup: "./support/wait-for-revision.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A page that only sometimes reloads by itself is a bug: a retry would hide it
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: { timeout: 15_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: published ?? `http://localhost:${PORT}`,
    locale: "es-ES",
    viewport: { width: 1280, height: 800 },
    actionTimeout: 15_000,
    trace: "retain-on-failure",
  },
  webServer: published
    ? undefined
    : {
        command: `pnpm --filter @cuentalibre/web exec vite preview --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
      },
});
