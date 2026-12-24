import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { shareRunning } from "../lib/shareRunning";
import { refreshSite } from "../scripts/ingestion/refreshSite";

test("simultaneous calls share one run, and later calls start a new one", async () => {
  let runs = 0;
  const load = shareRunning(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return ++runs;
  });
  assert.deepEqual(await Promise.all([load(), load(), load()]), [1, 1, 1]);
  assert.equal(await load(), 2);
});

test("a failure reaches every waiting call and is not kept", async () => {
  let runs = 0;
  const load = shareRunning(async () => {
    if (++runs === 1) throw new Error("offline");
    return "data";
  });
  const results = await Promise.allSettled([load(), load()]);
  assert.deepEqual(results.map((result) => result.status), ["rejected", "rejected"]);
  assert.equal(await load(), "data");
});

test("an import refreshes the site only when it is configured, and never fails because of it", async (t) => {
  const saved = { SITE_URL: process.env.SITE_URL, ADMIN_INGEST_SECRET: process.env.ADMIN_INGEST_SECRET };
  const fetchMock = mock.method(globalThis, "fetch", async () => new Response("{}"));
  mock.method(console, "log", () => {});
  mock.method(console, "warn", () => {});
  t.after(() => {
    mock.restoreAll();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  delete process.env.SITE_URL;
  process.env.ADMIN_INGEST_SECRET = "test";
  await refreshSite();
  assert.equal(fetchMock.mock.callCount(), 0);

  process.env.SITE_URL = "https://example.test";
  await refreshSite();
  const [url, init] = fetchMock.mock.calls[0].arguments as unknown as [URL, RequestInit];
  assert.equal(url.href, "https://example.test/api/admin/revalidate");
  assert.deepEqual(init.headers, { "x-admin-ingest-secret": "test" });

  fetchMock.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  await refreshSite();
});
