import assert from "node:assert/strict";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import * as Sentry from "@sentry/nextjs";

process.env.DATABASE_URL = "postgresql://test:test@example.test/test";
process.env.READINESS_SECRET = "readiness-test";

test("ownership POST accepts the Vercel and cutover secrets and reports failed runs", async (t) => {
  const { POST } =
    await import("../../src/app/api/cron/fantasy-ownership/route.ts");
  const originalFetch = neonConfig.fetchFunction;
  const events: Array<{ tags?: Record<string, unknown> }> = [];
  Sentry.init({
    dsn: "https://public@example.test/1",
    defaultIntegrations: false,
    beforeSend: (event) => {
      events.push(event);
      return null;
    },
  });
  t.after(async () => {
    neonConfig.fetchFunction = originalFetch;
    await Sentry.close(100);
  });

  let queries = 0;
  neonConfig.fetchFunction = async () => {
    queries++;
    throw new Error("test database unavailable");
  };
  const request = (token?: string) =>
    new Request("http://localhost/api/cron/fantasy-ownership", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  delete process.env.CRON_SECRET;
  delete process.env.OWNERSHIP_CRON_SECRET;
  assert.equal((await POST(request())).status, 503);

  process.env.CRON_SECRET = "vercel-cron-test";
  process.env.OWNERSHIP_CRON_SECRET = "ownership-cron-test";
  assert.equal((await POST(request())).status, 401);
  assert.equal((await POST(request("readiness-test"))).status, 401);
  assert.equal(queries, 0);
  assert.equal(events.length, 0);

  for (const [token, scheduler] of [
    ["vercel-cron-test", "vercel"],
    ["ownership-cron-test", "cron-job.org"],
  ]) {
    const failed = await POST(request(token));
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), {
      ok: false,
      code: "maintenance_failed",
    });
    assert.equal(events.at(-1)?.tags?.job, "fantasy-ownership");
    assert.equal(events.at(-1)?.tags?.scheduler, scheduler);
  }
  assert.equal(queries, 2);
  assert.equal(events.length, 2);

  delete process.env.OWNERSHIP_CRON_SECRET;
  assert.equal((await POST(request("ownership-cron-test"))).status, 401);
  assert.equal(queries, 2);
});
