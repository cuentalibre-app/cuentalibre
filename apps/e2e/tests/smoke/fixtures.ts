import { expect, test as base } from "@playwright/test";
import { published } from "../../support/env";
import { likeProduction } from "../../support/production";

/** How long a page is watched: a reload loop takes a second or two per turn. */
const WATCH_MS = 6000;

interface Fixtures {
  /** Watches the page for a while and fails unless it has loaded this many times. */
  expectLoads: (times: number) => Promise<void>;
}

/** The page runs as in production, without the demo's tour, and the test fails if it throws an error. */
export const test = base.extend<Fixtures>({
  page: async ({ page, baseURL }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => sessionStorage.setItem("cuentalibre:demo-tour", "skipped"));
    if (!published) await likeProduction(page, baseURL!);
    await use(page);
    expect(errors, "errors the page threw").toEqual([]);
  },
  expectLoads: async ({ page }, use) => {
    let loaded = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loaded++;
    });
    await use(async (times) => {
      await page.waitForTimeout(WATCH_MS);
      expect(loaded, "times the page loaded").toBe(times);
    });
  },
});

export { expect };
