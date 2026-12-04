import test from "node:test";
import assert from "node:assert/strict";
import { analyticsPath } from "../../src/lib/analytics.ts";
import { PUBLIC_PATHS, publicMetadata, SITE_URL } from "../../src/lib/seo.ts";
import {
  newsFeedHref,
  newsHref,
  readNewsSearch,
} from "../../src/components/news/news-urls.ts";

test("news URLs round-trip and normalize repeated team filters", () => {
  assert.deepEqual(readNewsSearch({ tag: "thailand" }), {
    query: "",
    tags: ["thailand"],
    page: 1,
  });
  const search = readNewsSearch({
    q: " goal ",
    tag: ["thailand", "", "buriram-united", "thailand"],
    page: "2",
  });
  assert.equal(
    newsHref(search),
    "/news?q=goal&tag=buriram-united&tag=thailand&page=2",
  );
  assert.equal(
    newsHref(search, "sample"),
    "/news/sample?q=goal&tag=buriram-united&tag=thailand&page=2",
  );
});

test("news feed URL keeps the filters and resumes from the cursor", () => {
  const cursor = {
    id: "1cf3ea5b-7a87-4980-b67f-e5dbd7a71d4a",
    publishedAt: "2026-12-04T03:30:00.123456Z",
  };
  const url = new URL(
    newsFeedHref(
      { query: "ไทย", tags: ["thailand", "buriram-united"], page: 3 },
      cursor,
    ),
    SITE_URL,
  );
  assert.equal(url.pathname, "/api/news");
  assert.equal(url.searchParams.get("q"), "ไทย");
  assert.deepEqual(url.searchParams.getAll("tag"), [
    "buriram-united",
    "thailand",
  ]);
  assert.equal(url.searchParams.get("page"), null);
  assert.equal(url.searchParams.get("afterId"), cursor.id);
  assert.equal(url.searchParams.get("afterDate"), cursor.publishedAt);
});

test("analytics never exposes private URL parameters or league identifiers", () => {
  assert.equal(
    analyticsPath("/team?email=private@example.com#secret"),
    "/team",
  );
  assert.equal(
    analyticsPath("/leagues/private-league-id?code=secret"),
    "/leagues/detail",
  );
  for (const path of [
    "/auth/complete?token=secret",
    "/api/auth/callback/google",
    "/email/unsubscribe?token=secret",
    "/admin/fantasy/participants/person",
    "/upgrade",
    "/unreviewed-page",
    "/how-to-play",
  ]) {
    assert.equal(analyticsPath(path), null);
  }
});

test("public football analytics uses safe labels for filters and news articles", () => {
  assert.equal(
    analyticsPath("/standings?competition=thai-league-1"),
    "/standings",
  );
  assert.equal(analyticsPath("/thai-football?month=2026-12"), "/thai-football");
  assert.equal(analyticsPath("/news?q=private#results"), "/news");
  assert.equal(
    analyticsPath("/news/match-preview?tag=private"),
    "/news/detail",
  );
  assert.equal(analyticsPath("/news/match-preview/extra"), null);
});

test("only the current rules and fixtures URLs are indexed and measured", () => {
  for (const retired of ["/how-to-play", "/thai-league/2026-27/fixtures"]) {
    assert.ok(!PUBLIC_PATHS.some((path) => path === retired));
    assert.equal(analyticsPath(retired), null);
  }
  for (const current of ["/rules", "/fixtures"] as const) {
    assert.ok(PUBLIC_PATHS.includes(current));
    assert.equal(analyticsPath(current), current);
  }
});

test("public pages have unique titles and canonical URLs in both languages", () => {
  for (const language of ["th", "en"] as const) {
    const titles = PUBLIC_PATHS.map((path) => {
      const metadata = publicMetadata(path, language);
      assert.equal(
        metadata.alternates?.canonical,
        new URL(path, SITE_URL).href,
      );
      assert.ok(metadata.description);
      assert.equal(metadata.openGraph?.url, metadata.alternates?.canonical);
      return metadata.title;
    });
    assert.equal(new Set(titles).size, PUBLIC_PATHS.length);
  }
});
