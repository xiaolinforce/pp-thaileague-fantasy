import assert from "node:assert/strict";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import * as Sentry from "@sentry/nextjs";

process.env.DATABASE_URL = "postgresql://test:test@example.test/test";
process.env.CRON_SECRET = "legacy-maintenance-test";
process.env.READINESS_SECRET = "readiness-test";

test("ownership POST authorizes only its own secret before using Neon and reports a failed run", async (t) => {
  const { GET, POST } =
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
  const request = (method: "GET" | "POST", token?: string) =>
    new Request("http://localhost/api/cron/fantasy-ownership", {
      method,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  delete process.env.OWNERSHIP_CRON_SECRET;
  assert.equal((await POST(request("POST"))).status, 503);

  process.env.OWNERSHIP_CRON_SECRET = "ownership-cron-test";
  assert.equal((await POST(request("POST"))).status, 401);
  assert.equal(
    (await POST(request("POST", "legacy-maintenance-test"))).status,
    401,
  );
  assert.equal((await POST(request("POST", "readiness-test"))).status, 401);
  assert.equal((await GET(request("GET", "ownership-cron-test"))).status, 401);
  assert.equal(queries, 0);
  assert.equal(events.length, 0);

  const failed = await POST(request("POST", "ownership-cron-test"));
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), {
    ok: false,
    code: "maintenance_failed",
  });
  assert.equal(queries, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.tags?.job, "fantasy-ownership");
});
