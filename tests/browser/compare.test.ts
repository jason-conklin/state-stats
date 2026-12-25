/**
 * Checks the Compare page in a real browser. It needs Chrome and a running copy of the app:
 *
 *   npm run build && npm start
 *   npm run test:browser
 *
 * BASE_URL points it at another copy, such as https://www.statestats.us. It only reads.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const SHARED_LINK =
  "/graph?mode=states&normalization=raw&startYear=2006&endYear=2019&metric=median_household_income&states=CA,TX,NY,FL";

let browser: Browser;
before(async () => {
  browser = await chromium.launch({ channel: "chrome" });
});
after(() => browser.close());

async function openPage(path: string, width = 1440, height = 920) {
  const context = await browser.newContext({ viewport: { width, height }, locale: "en-US" });
  const page = await context.newPage();
  const seen = { refreshes: 0, data: [] as string[], errors: [] as string[] };
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === "/graph" && request.resourceType() !== "document") seen.refreshes += 1;
    if (pathname === "/api/graph-data") seen.data.push(request.url());
  });
  page.on("console", (message) => {
    if (message.type() === "error") seen.errors.push(message.text());
  });
  page.on("pageerror", (error) => seen.errors.push(String(error)));
  await page.goto(BASE_URL + path, { waitUntil: "commit" });
  await page.locator(".recharts-line").first().waitFor();
  return { page, seen, close: () => context.close() };
}

const query = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);
const picker = (page: Page) => page.locator("button[aria-haspopup=listbox]:visible").first();
const state = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function waitForQuery(page: Page, matches: (values: Record<string, string>) => boolean) {
  await page.waitForURL((url) => matches(Object.fromEntries(url.searchParams)), { timeout: 10_000, waitUntil: "commit" });
}

async function pickMetric(page: Page, name: string) {
  await picker(page).click();
  await page.getByRole("option", { name }).click();
  await page.getByRole("heading", { name: `State comparison: ${name}` }).waitFor();
}

test("Compare page: requests, address and history", async (t) => {
  const { page, seen, close } = await openPage("/graph");

  await t.test("settles after loading", () => page.waitForLoadState("networkidle", { timeout: 15_000 }));

  await t.test("does not refetch while idle", async () => {
    const before = seen.refreshes;
    await page.waitForTimeout(8000);
    assert.equal(seen.refreshes - before, 0);
    assert.ok(before <= 5, `${before} refreshes while loading`);
  });

  const beforeChanges = seen.refreshes;
  await t.test("a new metric reaches the address", async () => {
    await pickMetric(page, "Unemployment Rate");
    await waitForQuery(page, ({ metric }) => metric === "unemployment_rate");
  });

  await t.test("a new metric loads its data once", async () => {
    await page.waitForTimeout(1500);
    assert.equal(seen.data.length, 1);
    assert.match(seen.data[0], /metric=unemployment_rate/);
  });

  await t.test("a new state reaches the address", async () => {
    await state(page, "Ohio (OH)").check();
    await waitForQuery(page, ({ states }) => states.split(",").includes("OH"));
  });

  await t.test("a new start year reaches the address", async () => {
    const start = Number(query(page).startYear);
    await page.getByLabel("Start year").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await waitForQuery(page, ({ startYear }) => Number(startYear) === start + 2);
  });

  await t.test("the normalization reaches the address", async () => {
    await page.getByRole("button", { name: /Relative change/ }).click();
    await waitForQuery(page, ({ normalization }) => normalization === "indexed");
  });

  await t.test("each change refreshes the page only a few times", async () => {
    await page.waitForTimeout(3000);
    const refreshes = seen.refreshes - beforeChanges;
    assert.ok(refreshes <= 14, `${refreshes} refreshes for 4 changes`);
  });

  await t.test("a reload keeps the comparison", async () => {
    const url = page.url();
    await page.reload({ waitUntil: "commit" });
    await page.locator(".recharts-line").first().waitFor();
    await page.waitForTimeout(1500);
    assert.equal(page.url(), url);
    assert.ok(await state(page, "Ohio (OH)").isChecked());
    assert.match(await picker(page).innerText(), /Unemployment Rate/);
  });

  for (const [name, pause] of [["quick", 0], ["spaced", 60]] as const) {
    await t.test(`${name} changes leave the address in step`, async () => {
      const texas = state(page, "Texas (TX)");
      for (let click = 0; click < 7; click += 1) {
        await texas.click();
        await page.waitForTimeout(pause);
      }
      await page.waitForTimeout(2000);
      assert.equal(query(page).states.split(",").includes("TX"), await texas.isChecked());
    });
  }

  await t.test("comparing metrics reaches the address", async () => {
    await page.getByRole("button", { name: /Compare Metrics/ }).click();
    await waitForQuery(page, ({ mode, metrics }) => mode === "metrics" && Boolean(metrics));
  });

  await t.test("does not refetch while comparing metrics", async () => {
    await page.waitForTimeout(2500);
    const before = seen.refreshes;
    await page.waitForTimeout(3000);
    assert.equal(seen.refreshes - before, 0);
  });

  const compareUrl = page.url();
  await t.test("the map link leaves the page", async () => {
    await page.locator("a[href='/']:visible").first().click();
    await page.waitForURL((url) => url.pathname === "/");
    await page.waitForTimeout(1000);
  });

  await t.test("Back returns to the same comparison", async () => {
    await page.goBack();
    await page.getByRole("heading", { name: /metric comparison/ }).waitFor();
    await page.waitForTimeout(2000);
    assert.equal(page.url(), compareUrl);
  });

  await t.test("does not refetch after Back", async () => {
    const before = seen.refreshes;
    await page.waitForTimeout(3000);
    assert.equal(seen.refreshes - before, 0);
  });

  await t.test("Forward returns to the map", async () => {
    await page.goForward();
    await page.waitForURL((url) => url.pathname === "/");
  });

  await t.test("logs no errors", () => assert.deepEqual(seen.errors, []));
  await close();
});

test("Compare page: an undone change never reaches the address", async () => {
  const { page, close } = await openPage(SHARED_LINK);
  await page.waitForTimeout(1500);
  await page.route(/\/graph\?/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue().catch(() => {});
  });
  await page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seenSearches: seen });
    setInterval(() => seen.add(new URLSearchParams(location.search).get("states") ?? ""), 10);
  });
  await state(page, "Ohio (OH)").click();
  await page.waitForTimeout(150);
  await state(page, "Ohio (OH)").click();
  await page.waitForTimeout(4000);
  const seen = await page.evaluate(() => [...(window as unknown as { seenSearches: Set<string> }).seenSearches]);
  assert.deepEqual(seen, ["CA,TX,NY,FL"]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await close();
});

test("Compare page: a shared link opens its comparison", async () => {
  const { page, seen, close } = await openPage(SHARED_LINK);
  await page.waitForTimeout(2500);
  const { states, startYear, endYear, metric } = query(page);
  assert.deepEqual({ states, startYear, endYear, metric }, {
    states: "CA,TX,NY,FL",
    startYear: "2006",
    endYear: "2019",
    metric: "median_household_income",
  });
  for (const name of ["California (CA)", "Texas (TX)", "New York (NY)", "Florida (FL)"]) {
    assert.ok(await state(page, name).isChecked(), name);
  }
  const before = seen.refreshes;
  await page.waitForTimeout(3000);
  assert.equal(seen.refreshes - before, 0);
  await close();
});

for (const [width, height] of [[1440, 920], [1024, 800], [390, 844], [360, 780]]) {
  test(`Compare page at ${width}px`, async (t) => {
    const { page, close } = await openPage(SHARED_LINK, width, height);

    await t.test("metric names fit in the picker", async () => {
      for (const name of ["Average Annual Temperature", "Total Population", "Median Household Income"]) {
        await pickMetric(page, name);
        const isCut = await picker(page).evaluate((button, text) => {
          const label = [...button.querySelectorAll("span")].find(
            (span) => !span.children.length && span.textContent === text,
          );
          return !label || label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight + 1;
        }, name);
        assert.equal(isCut, false, name);
      }
    });

    await t.test("the last year on the axis is not clipped", async () => {
      const overflow = await page.evaluate(() => {
        const chart = document.querySelector("svg.recharts-surface")!.getBoundingClientRect();
        const labels = [...document.querySelectorAll(".recharts-xAxis text")];
        return labels.length ? Math.max(...labels.map((label) => label.getBoundingClientRect().right - chart.right)) : null;
      });
      assert.ok(overflow !== null && overflow <= 0.2, `${overflow}px past the edge`);
    });
    await close();
  });
}
