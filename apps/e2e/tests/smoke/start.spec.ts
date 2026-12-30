import { expect, test } from "./fixtures";

test("sign-in starts and stays put", async ({ page, expectLoads }) => {
  await page.goto("/entrar");
  await expect(page.locator("h1").first()).toBeVisible();
  await expectLoads(1);
});

test("the demo starts and opens a screen loaded on demand", async ({ page, expectLoads }) => {
  await page.goto("/demo");
  await page.locator('a[href="/demo/ventas/facturas"]').first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Facturas emitidas" })).toBeVisible();
  await expect(page.locator("main tbody tr").first()).toBeVisible();
  await expectLoads(1);
});

// Halfway through a deployment
test("a missing script reloads the page once, then shows a notice", async ({ page, expectLoads }) => {
  await page.route("**/assets/index-*.js", (route) =>
    route.fulfill({ contentType: "text/html", body: "<html></html>" }),
  );
  await page.goto("/demo");
  await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
  await expectLoads(2);
});
