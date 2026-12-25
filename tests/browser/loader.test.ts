/** Checks that the loading screen stops working once it is gone. See compare.test.ts for how to run it. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

let browser: Browser;
before(async () => {
  browser = await chromium.launch({ channel: "chrome" });
});
after(() => browser.close());

const openPage = async (path: string, reducedMotion: "reduce" | "no-preference" = "no-preference") => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion });
  await page.goto(BASE_URL + path);
  return page;
};

const animations = (page: Page) =>
  page.evaluate(() => document.getAnimations().map((animation) => (animation as CSSAnimation).animationName));
const loader = (page: Page) => page.getByText("Loading StateStats...");
const logo = (page: Page) => page.getByRole("button", { name: "StateStats home" }).first();

for (const path of ["/", "/graph", "/data-sources", "/about"]) {
  test(`nothing animates on ${path} after loading`, async () => {
    const page = await openPage(path);
    await page.waitForTimeout(2500);
    assert.deepEqual(await animations(page), []);
    await page.close();
  });
}

test("the loading screen shows, animates and stops", async () => {
  const page = await openPage("/about");
  await page.waitForTimeout(1500);
  for (let visit = 0; visit < 2; visit += 1) {
    await logo(page).click();
    await loader(page).first().waitFor({ timeout: 2000 });
    assert.ok((await animations(page)).includes("ss-loader-frame-cycle"));
    await page.waitForURL((url) => url.pathname === "/");
    await loader(page).first().waitFor({ state: "hidden", timeout: 10_000 });
    await page.waitForTimeout(500);
    assert.deepEqual(await animations(page), []);
    await page.locator("a[href='/about']:visible").first().click();
    await page.waitForURL((url) => url.pathname === "/about");
    await page.waitForTimeout(1500);
    assert.deepEqual(await animations(page), []);
  }
  await page.close();
});

test("the loading screen does not animate with reduced motion", async () => {
  const page = await openPage("/about", "reduce");
  await page.waitForTimeout(1500);
  await logo(page).click();
  await loader(page).first().waitFor({ timeout: 2000 });
  assert.deepEqual((await animations(page)).filter(Boolean), []);
  await page.close();
});
