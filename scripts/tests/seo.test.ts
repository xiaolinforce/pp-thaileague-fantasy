import test from "node:test";
import assert from "node:assert/strict";
import { analyticsPage, analyticsPath } from "../../src/lib/analytics.ts";
import { newsImageSrcSet } from "../../src/lib/news-image-sources.ts";
import {
  PUBLIC_PATHS,
  publicMetadata,
  SITE_URL,
  websiteSchema,
} from "../../src/lib/seo.ts";
import {
  newsFeedHref,
  newsHref,
  readNewsSearch,
} from "../../src/components/news/news-urls.ts";

test("news thumbnails use Wikimedia's standard widths and preserve file names", () => {
  const path = "1/1e/Soccer_ball_on_ground.jpg";
  const root = "https://upload.wikimedia.org/wikipedia/commons";
  assert.deepEqual(
    newsImageSrcSet(`${root}/${path}`)?.split(", "),
    [330, 500, 960, 1280].map(
      (width) =>
        `${root}/thumb/${path}/${width}px-Soccer_ball_on_ground.jpg ${width}w`,
    ),
  );
  assert.equal(
    newsImageSrcSet(`${root}/thumb/${path}/500px-Soccer_ball_on_ground.jpg`),
    undefined,
  );
});

test("photo CDN widths preserve provider metadata without a second DPR or fixed height", () => {
  const sources = [
    [
      "https://images.unsplash.com/photo-123-a?fm=jpg&ixid=sample&h=750&dpr=2",
      "format",
    ],
    [
      "https://images.pexels.com/photos/123/pexels-photo-123.jpeg?ixid=sample&h=750&dpr=2",
      "compress",
    ],
  ];
  for (const [source, auto] of sources) {
    const candidate = newsImageSrcSet(source)
      ?.split(", ")
      .find((entry) => entry.endsWith(" 750w"));
    assert.ok(candidate);
    const url = new URL(candidate.split(" ")[0]);
    assert.equal(url.searchParams.get("ixid"), "sample");
    assert.equal(url.searchParams.get("w"), "750");
    assert.equal(url.searchParams.get("auto"), auto);
    for (const param of ["fm", "h", "dpr"])
      assert.equal(url.searchParams.has(param), false);
  }
  assert.equal(
    newsImageSrcSet("https://images.unsplash.com.example.org/photo-123-a"),
    undefined,
  );
  assert.equal(newsImageSrcSet("https://example.org/news.jpeg"), undefined);
  assert.equal(
    newsImageSrcSet("https://images.pexels.com/photos/123/animation.gif"),
    undefined,
  );
});

test("news URLs round-trip and normalize repeated team filters", () => {
  assert.deepEqual(readNewsSearch({ tag: "thailand" }), {
    query: "",
    tags: ["thailand-men", "thailand-women"],
    page: 1,
  });
  const search = readNewsSearch({
    q: " goal ",
    tag: ["thailand", "", "buriram-united", "thailand-men"],
    page: "2",
  });
  assert.equal(
    newsHref(search),
    "/news?q=goal&tag=buriram-united&tag=thailand-men&tag=thailand-women&page=2",
  );
  assert.equal(
    newsHref(search, "sample"),
    "/news/sample?q=goal&tag=buriram-united&tag=thailand-men&tag=thailand-women&page=2",
  );
});

test("news feed URL keeps the filters and resumes from the cursor", () => {
  const cursor = {
    id: "1cf3ea5b-7a87-4980-b67f-e5dbd7a71d4a",
    publishedAt: "2026-12-04T03:30:00.123456Z",
  };
  const url = new URL(
    newsFeedHref(
      { query: "ไทย", tags: ["other-teams", "buriram-united"], page: 3 },
      cursor,
    ),
    SITE_URL,
  );
  assert.equal(url.pathname, "/api/news");
  assert.equal(url.searchParams.get("q"), "ไทย");
  assert.deepEqual(url.searchParams.getAll("tag"), [
    "buriram-united",
    "other-teams",
  ]);
  assert.equal(url.searchParams.get("page"), null);
  assert.equal(url.searchParams.get("afterId"), cursor.id);
  assert.equal(url.searchParams.get("afterDate"), cursor.publishedAt);
});

test("only the production origin can report a sanitized page to Analytics", () => {
  const path = "/leagues/private-id?code=secret";
  for (const origin of [
    "https://fantasy.ppfootball.net",
    "https://www.ppthaileague.com",
    "https://pp-thaileague-fantasy.vercel.app",
    "http://localhost:3006",
    "http://ppthaileague.com",
  ]) {
    assert.equal(analyticsPage(origin, path), null);
  }
  assert.deepEqual(analyticsPage("https://ppthaileague.com", path), {
    page_location: "https://ppthaileague.com/leagues/detail",
    page_title: "/leagues/detail",
  });
  assert.equal(
    analyticsPage(SITE_URL, "/email/unsubscribe?token=secret"),
    null,
  );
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

test("the home and onboarding routes have separate search and measurement policies", () => {
  assert.ok(PUBLIC_PATHS.includes("/"));
  for (const path of ["/home", "/start-fantasy"]) {
    assert.ok(!PUBLIC_PATHS.some((publicPath) => publicPath === path));
  }
  assert.equal(analyticsPath("/home"), null);
  assert.deepEqual(
    analyticsPage(
      SITE_URL,
      "/start-fantasy?returnTo=%2Fleagues%2Fprivate#secret",
    ),
    {
      page_location: `${SITE_URL}/start-fantasy`,
      page_title: "/start-fantasy",
    },
  );
  assert.deepEqual(analyticsPage(SITE_URL, "/?utm_source=test"), {
    page_location: `${SITE_URL}/`,
    page_title: "/",
  });
});

test("public pages have unique titles and canonical URLs in both languages", () => {
  assert.equal(SITE_URL, "https://ppthaileague.com");
  assert.equal(websiteSchema.url, SITE_URL);
  assert.equal(websiteSchema["@id"], `${SITE_URL}/#website`);
  assert.equal(websiteSchema.publisher.url, "https://www.ppfootball.net/");
  const shareImage = {
    url: `${SITE_URL}/og-pp-thai-league.jpg`,
    width: 1200,
    height: 630,
    type: "image/jpeg",
    alt: "PP Thai League",
  };
  for (const language of ["th", "en"] as const) {
    const titles = PUBLIC_PATHS.map((path) => {
      const metadata = publicMetadata(path, language);
      assert.equal(
        metadata.alternates?.canonical,
        new URL(path, SITE_URL).href,
      );
      assert.ok(metadata.description);
      assert.equal(metadata.openGraph?.url, metadata.alternates?.canonical);
      assert.deepEqual(metadata.openGraph?.images, [shareImage]);
      assert.deepEqual(metadata.twitter?.images, [shareImage]);
      return metadata.title;
    });
    assert.equal(new Set(titles).size, PUBLIC_PATHS.length);
  }
});
