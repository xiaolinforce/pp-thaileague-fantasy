import assert from "node:assert/strict";
import test from "node:test";
import {
  unstable_doesMiddlewareMatch,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import nextConfig from "../../next.config";
import { config, proxy } from "../../src/proxy";

const old = "https://fantasy.ppfootball.net";
const current = "https://ppthaileague.com";
const www = "https://www.ppthaileague.com";
const session = {
  accept: "text/html,application/xhtml+xml",
  cookie: "__Secure-pp-thaileague-fantasy.session_token=example",
};

test("admin password links suppress referrers without changing ordinary form navigation", async () => {
  for (const [path, expected] of [
    ["/admin/fantasy/login?p=example%2Bpassword", "no-referrer"],
    ["/api/admin/fantasy/magic-link", "no-referrer"],
    ["/admin/fantasy/login", "strict-origin-when-cross-origin"],
    ["/admin/fantasy/login?link=invalid", "strict-origin-when-cross-origin"],
  ]) {
    const response = await unstable_getResponseFromNextConfig({
      url: current + path,
      nextConfig,
    });
    assert.equal(response.headers.get("referrer-policy"), expected, path);
  }
});

test("Proxy scopes extra traffic to the two migrating hosts, excluding APIs and Next assets", () => {
  const matches = (url: string) =>
    unstable_doesMiddlewareMatch({ config, url });
  for (const host of [old, www]) {
    assert.ok(matches(host + "/news/article"));
    assert.ok(matches(host + "/sitemap.xml"));
    assert.ok(!matches(host + "/api/guest-migration/start"));
    assert.ok(!matches(host + "/_next/static/chunk.js"));
  }
  assert.ok(!matches(current + "/team"));
  assert.ok(!matches(current + "/home"));
  assert.ok(!matches(old + ".example.org/team"));
  assert.ok(matches(current + "/"));
  assert.ok(matches(current + "/start-fantasy"));
  assert.ok(matches(current + "/admin/fantasy/login"));
  assert.ok(matches(current + "/match-operations/report"));
});

test("password links forward a single query password without putting it in the rewrite URL", () => {
  const login = current + "/admin/fantasy/login";
  const password = "  รหัส +#& 🔒  ";
  const sample = encodeURIComponent(password);
  const header = "x-middleware-request-x-pp-admin-magic-link";
  const destination = current + "/api/admin/fantasy/magic-link";

  for (const [query, forwarded] of [
    [`?p=${sample}&next=https://example.com`, password],
    [`?p=${sample}&p=duplicate`, ""],
    ["?p=", ""],
    [`?p=${"a".repeat(257)}`, ""],
  ]) {
    const response = proxy(
      new NextRequest(login + query, {
        headers: { "x-pp-admin-magic-link": "untrusted" },
      }),
    );
    assert.equal(response.headers.get("x-middleware-rewrite"), destination);
    assert.equal(
      response.headers.get(header),
      Buffer.from(forwarded, "utf8").toString("base64url"),
    );
  }
  assert.equal(
    proxy(new NextRequest(login)).headers.get("x-middleware-next"),
    "1",
  );
  assert.equal(
    proxy(
      new NextRequest(login + `?p=${sample}`, { method: "POST" }),
    ).headers.get("x-middleware-next"),
    "1",
  );
  for (const request of [
    new NextRequest(login + `?p=${sample}`, { method: "HEAD" }),
    new NextRequest(login + `?p=${sample}`, {
      headers: { "next-router-prefetch": "1" },
    }),
    new NextRequest(login + `?p=${sample}`, {
      headers: { "sec-purpose": "prefetch;prerender" },
    }),
  ]) {
    const response = proxy(request);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("x-middleware-rewrite"), null);
  }
});

test("production domain migration", (t) => {
  const env = {
    ...process.env,
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SITE_URL: current,
  };
  t.mock.property(process, "env", env);
  for (const host of [old, www]) {
    for (const [source, target] of [
      ["/", "/"],
      [
        "/?returnTo=%2Fleagues%3Fjoin%3DABCD2345",
        "/start-fantasy?returnTo=%2Fleagues%3Fjoin%3DABCD2345",
      ],
      ["/how-to-play", "/rules"],
      ["/thai-league/2026-27/fixtures", "/fixtures"],
      ["/match-operations/report", "/admin/fantasy/match-operations/report"],
      [
        "/news/example?tag=a&tag=b&q=x%20y",
        "/news/example?tag=a&tag=b&q=x%20y",
      ],
      ["//example.org/page", "//example.org/page"],
    ]) {
      for (const method of ["GET", "HEAD"]) {
        const response = proxy(new NextRequest(host + source, { method }));
        assert.equal(response.status, 301);
        assert.equal(response.headers.get("location"), current + target);
        assert.match(response.headers.get("cache-control")!, /no-store/);
      }
    }
  }
  for (const [method, path] of [
    ["POST", "/api/email/deadline-unsubscribe?token=example"],
    ["POST", "/api/webhooks/resend-reminders"],
    ["GET", "/api/auth/callback/google"],
    ["GET", "/api/cron/auth-maintenance"],
    ["GET", "/_next/image"],
    ["POST", "/team"],
    ["OPTIONS", "/rules"],
  ]) {
    const response = proxy(
      new NextRequest(old + path, { method, headers: session }),
    );
    assert.equal(response.headers.get("x-middleware-next"), "1");
  }
  for (const host of [
    current,
    "https://preview.vercel.app",
    old + ".example.org",
  ]) {
    const request = new NextRequest(host + "/team", {
      headers: { "x-forwarded-host": "fantasy.ppfootball.net" },
    });
    assert.equal(proxy(request).headers.get("x-middleware-next"), "1");
  }
  const path = "/leagues?code=a%2Bb&source=invite";
  const handoff = proxy(new NextRequest(old + path, { headers: session }));
  const start = new URL(handoff.headers.get("location")!);
  assert.equal(handoff.status, 302);
  assert.equal(
    start.origin + start.pathname,
    old + "/api/guest-migration/start",
  );
  assert.equal(start.searchParams.get("returnTo"), path);
  assert.equal(handoff.headers.get("cache-control"), "private, no-store");
  assert.equal(handoff.headers.get("referrer-policy"), "no-referrer");

  const loginPath = "/admin/fantasy/login";
  const movedLogin = proxy(
    new NextRequest(old + loginPath + "?p=example-password", {
      headers: session,
    }),
  );
  assert.equal(movedLogin.headers.get("location"), current + loginPath);
  assert.equal(movedLogin.headers.get("referrer-policy"), "no-referrer");

  const entryHandoff = proxy(
    new NextRequest(old + "/?returnTo=/profile", { headers: session }),
  );
  const entryStart = new URL(entryHandoff.headers.get("location")!);
  assert.equal(entryHandoff.status, 302);
  assert.equal(
    entryStart.searchParams.get("returnTo"),
    "/start-fantasy?returnTo=%2Fprofile",
  );
  for (const url of [
    www + "/team",
    old + "/email/unsubscribe?token=example",
    old + "/auth/complete",
    old + "/logo.png",
  ]) {
    assert.equal(proxy(new NextRequest(url, { headers: session })).status, 301);
  }
  for (const [environment, url] of [
    ["preview", current],
    ["production", old],
  ]) {
    env.VERCEL_ENV = environment;
    env.NEXT_PUBLIC_SITE_URL = url;
    assert.equal(
      proxy(new NextRequest(old + "/team")).headers.get("x-middleware-next"),
      "1",
    );
    const retired = proxy(new NextRequest(old + "/how-to-play?q=1"));
    assert.equal(retired.status, 308);
    assert.equal(retired.headers.get("location"), old + "/rules?q=1");
  }
});

test("redirects validated legacy entry links while leaving public routes alone", () => {
  const legacy = "/?returnTo=%2Fleagues%3Fjoin%3DABCD2345";
  for (const method of ["GET", "HEAD"]) {
    const response = proxy(new NextRequest(current + legacy, { method }));
    assert.equal(response.status, 307);
    assert.equal(
      response.headers.get("location"),
      current + "/start-fantasy?returnTo=%2Fleagues%3Fjoin%3DABCD2345",
    );
  }
  for (const path of [
    "/",
    "/?source=campaign",
    "/?returnTo=",
    "/?returnTo=%2F%2Fexample.com",
    "/?returnTo=%2Fteam%2F..%2Fstart-fantasy",
    "/?returnTo=%2Fteam&returnTo=%2Fprofile",
    "/home",
    "/start-fantasy?returnTo=%2Fprofile",
  ]) {
    assert.equal(
      proxy(new NextRequest(current + path)).headers.get("x-middleware-next"),
      "1",
      path,
    );
  }
});

test("rejects unsupported native multipart forms on both entry pages without reading the body", async () => {
  const form = new FormData();
  form.set("$ACTION_ID_missing", "");
  for (const path of ["/?returnTo=/team", "/start-fantasy"]) {
    const request = new NextRequest("https://example.test" + path, {
      method: "POST",
      body: form,
    });
    const response = proxy(request);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(request.bodyUsed, false);
    assert.equal(await response.text(), "Unsupported form submission.");
  }
});

test("preserves JS Server Actions, other routes and normal page navigation", () => {
  for (const [path, method, headers] of [
    ["/", "GET", {}],
    ["/", "HEAD", {}],
    [
      "/",
      "POST",
      {
        "next-action": "action-id",
        "content-type": "multipart/form-data; boundary=test",
      },
    ],
    [
      "/start-fantasy",
      "POST",
      {
        "next-action": "action-id",
        "content-type": "multipart/form-data; boundary=test",
      },
    ],
    [
      "/",
      "POST",
      {
        "next-action": "action-id",
        "content-type": "text/plain;charset=UTF-8",
      },
    ],
    [
      "/api/auth/sign-in/email-otp",
      "POST",
      { "content-type": "application/json" },
    ],
    ["/team", "POST", { "content-type": "multipart/form-data; boundary=test" }],
    [
      "/admin/fantasy/gameweeks",
      "POST",
      { "content-type": "multipart/form-data; boundary=test" },
    ],
  ] as const) {
    const response = proxy(
      new NextRequest(`https://example.test${path}`, { method, headers }),
    );
    assert.equal(
      response.headers.get("x-middleware-next"),
      "1",
      `${method} ${path}`,
    );
  }
});
