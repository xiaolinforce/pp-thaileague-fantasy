import assert from "node:assert/strict";

const origin = new URL(process.argv[2] || "http://127.0.0.1:3016").origin;
const publicOrigin = "https://ppthaileague.com";
const paths = [
  "/",
  "/rules",
  "/help",
  "/privacy",
  "/terms",
  "/fixtures",
  "/standings",
  "/thai-football",
  "/news",
];
const titles = [];
for (const path of paths) {
  const response = await fetch(origin + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(60000),
    headers: { "User-Agent": "Googlebot" },
  });
  assert.equal(response.status, 200, path);
  assert.doesNotMatch(
    response.headers.get("x-robots-tag") ?? "",
    /\bnoindex\b/i,
    `${path}: noindex header must not override public metadata`,
  );
  const html = await response.text();
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
  assert.equal(
    new URL(canonical?.[1]).href,
    new URL(path, publicOrigin).href,
    `${path}: canonical`,
  );
  assert.match(
    html,
    /name="robots" content="index, follow"/,
    `${path}: indexable`,
  );
  assert.doesNotMatch(
    html,
    /http-equiv="refresh"/,
    `${path}: no auth redirect`,
  );
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title, `${path}: title`);
  titles.push(title);
  console.log(`PASS public ${path}`);
}
assert.equal(new Set(titles).size, paths.length);
for (const language of ["th", "en"]) {
  const response = await fetch(origin, {
    headers: {
      Cookie: `thai-fantasy-language=${language}`,
      "User-Agent": "Googlebot",
    },
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.status, 200, `home ${language}`);
  const html = await response.text();
  assert.match(html, new RegExp(`<html[^>]+lang="${language}"`));
  const main = Array.from(
    html.matchAll(/<main\b[^>]*\bid="main-content"[^>]*>([\s\S]*?)<\/main>/g),
    ([, content]) => content,
  ).find((content) => content.includes('id="home-fixtures-title"'));
  assert.ok(main, `home ${language}: server-rendered summary`);
  const mainPaths = Array.from(
    main.matchAll(/<a\b[^>]*\shref="(\/[^"]*)"/g),
    ([, href]) => new URL(href, publicOrigin).pathname,
  );
  for (const path of [
    "/start-fantasy",
    "/fixtures",
    "/standings",
    "/thai-football",
    "/news",
  ]) {
    assert.ok(mainPaths.includes(path), `home ${language}: link to ${path}`);
  }
  const navigation = Array.from(
    html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g),
  );
  assert.ok(
    navigation.some(([, nav]) => nav.includes('href="/start-fantasy"')),
    `home ${language}: navigation links to start fantasy`,
  );
  assert.match(main, /class="fixture-row\b/, `home ${language}: fixture rows`);
  const standingsRows = main.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1];
  const rankCount = [...(standingsRows ?? "").matchAll(/<tr\b/g)].length;
  assert.ok(rankCount > 0 && rankCount <= 6, `home ${language}: top standings`);
  const heading = main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  assert.ok(heading?.trim(), `home ${language}: server-rendered heading`);
  assert.match(
    heading,
    language === "th" ? /แฟนตาซีไทยลีก/u : /Thai League Fantasy/,
    `home ${language}: localized heading`,
  );
  assert.ok(
    main.includes(
      language === "th" ? "เริ่มเล่นแฟนตาซี" : "Start playing Fantasy",
    ),
    `home ${language}: localized start choice`,
  );
  const website = Array.from(
    html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ([, value]) => JSON.parse(value),
  ).find((item) => item["@type"] === "WebSite");
  assert.equal(
    new URL(website?.url).href,
    new URL("/", publicOrigin).href,
    `home ${language}: WebSite structured data`,
  );
  console.log(`PASS home ${language} is localized before hydration`);

  const start = await fetch(origin + "/start-fantasy", {
    redirect: "manual",
    headers: {
      Cookie: `thai-fantasy-language=${language}`,
      "User-Agent": "Googlebot",
    },
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(start.status, 200, `start fantasy ${language}`);
  assert.equal(start.headers.get("x-robots-tag"), "noindex, nofollow");
  const onboarding = await start.text();
  assert.match(onboarding, /name="robots" content="noindex, nofollow"/);
  assert.match(onboarding, /<div\b[^>]*\bclass="app-shell"/);
  assert.match(onboarding, /<main\b[^>]*\bclass="fantasy-sign-in"/);
  const sidebar = onboarding.match(
    /<aside\b[^>]*\bclass="sidebar"[^>]*>([\s\S]*?)<\/aside>/,
  )?.[1];
  assert.ok(sidebar, `start fantasy ${language}: desktop sidebar`);
  assert.ok(
    Array.from(sidebar.matchAll(/<a\b[^>]*>/g), ([link]) => link).some(
      (link) =>
        link.includes('href="/start-fantasy"') &&
        link.includes('aria-current="page"'),
    ),
    `start fantasy ${language}: active Start playing navigation link`,
  );
  assert.ok(
    onboarding.includes(
      language === "th" ? "ทดลองเล่นแบบไม่สมัครสมาชิก" : "Play as Guest",
    ),
    `start fantasy ${language}: localized Guest choice`,
  );
  console.log(
    `PASS start fantasy ${language} uses the app shell, is localized and noindex`,
  );
}
const invite = "/leagues?join=ABCD2345";
const legacyStart = await fetch(
  `${origin}/?returnTo=${encodeURIComponent(invite)}`,
  { redirect: "manual", signal: AbortSignal.timeout(60000) },
);
assert.equal(
  legacyStart.status,
  307,
  "legacy sign-in link temporarily redirects",
);
const startLocation = new URL(legacyStart.headers.get("location"), origin);
assert.equal(startLocation.pathname, "/start-fantasy");
assert.equal(startLocation.searchParams.get("returnTo"), invite);
console.log("PASS legacy sign-in link preserves the invitation");

const retiredHome = await fetch(origin + "/home", {
  redirect: "manual",
  signal: AbortSignal.timeout(60000),
});
assert.equal(retiredHome.status, 404, "/home is retired without redirect");
assert.equal(retiredHome.headers.get("location"), null);
console.log("PASS retired /home returns 404");

for (const language of ["th", "en"]) {
  for (const [path, target, labels] of [
    ["/fixtures", "/standings", { th: "ตารางคะแนน", en: "Standings" }],
    ["/standings", "/fixtures", { th: "โปรแกรมไทยลีก", en: "T1 Fixtures" }],
  ]) {
    const response = await fetch(origin + path, {
      headers: {
        Cookie: `thai-fantasy-language=${language}`,
        "User-Agent": "Googlebot",
      },
      signal: AbortSignal.timeout(60000),
    });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    // Both pages link through the app navigation, with an icon before the label.
    const navigation = Array.from(
      html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g),
    );
    const link = new RegExp(
      `<a\\b[^>]*\\shref="${target}"[^>]*>([\\s\\S]*?)</a>`,
      "g",
    );
    assert.ok(
      navigation.some(([, nav]) =>
        Array.from(nav.matchAll(link)).some(
          ([, label]) =>
            label.replace(/<[^>]*>/g, "").trim() === labels[language],
        ),
      ),
      `${path} ${language}: server-rendered navigation link to ${target}`,
    );
    // A streamed loading boundary can include its own main before the page.
    const main = Array.from(
      html.matchAll(/<main\b[^>]*>([\s\S]*?)<\/main>/g),
      ([, content]) => content,
    ).find((content) => /<h1\b/.test(content));
    assert.ok(main, `${path} ${language}: server-rendered content`);
    if (path === "/fixtures") {
      assert.match(
        main,
        /class="fixture-row\b/,
        "fixture rows are in the HTML",
      );
    }
    if (path === "/standings") {
      assert.match(
        main,
        /<tbody><tr\b/,
        "published standings rows are in the HTML",
      );
      assert.match(
        html,
        language === "th" ? /<title>ตารางคะแนน/ : /<title>[^<]+ standings /,
      );
    }
  }
  console.log(`PASS reciprocal football links and standings in ${language}`);
}
for (const query of [
  "competition=unused-competition",
  "season=unused-season",
  "competition=&competition=unused-competition",
]) {
  const response = await fetch(`${origin}/standings?${query}`, {
    headers: { "User-Agent": "Googlebot" },
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.status, 200, "standings selectors remain usable");
  const html = await response.text();
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.equal(
    html.match(/<link rel="canonical" href="([^"]+)"/)?.[1],
    new URL("/standings", publicOrigin).href,
  );
}
console.log("PASS standings selector URLs use noindex and the main canonical");
const retiredPaths = [
  ["/how-to-play", "/rules"],
  ["/thai-league/2026-27/fixtures", "/fixtures"],
];
for (const [source, destination] of retiredPaths) {
  const response = await fetch(origin + source, { redirect: "manual" });
  assert.equal(response.status, 308, `${source} permanently redirects`);
  assert.equal(
    new URL(response.headers.get("location"), origin).pathname,
    destination,
  );
  console.log(`PASS ${source} redirects to ${destination}`);
}
for (const path of [
  "/team",
  "/points",
  "/leagues",
  "/admin/fantasy",
  "/admin/fantasy/news",
  "/auth/complete",
  "/email/unsubscribe",
]) {
  const response = await fetch(origin + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow", path);
  console.log(`PASS private ${path}`);
}
const sitemap = await (await fetch(origin + "/sitemap.xml")).text();
const sitemapUrls = Array.from(
  sitemap.matchAll(/<loc>([^<]+)<\/loc>/g),
  ([, url]) => url,
);
const publicUrls = new Set(
  paths.map((path) => new URL(path, publicOrigin).href),
);
assert.equal(
  new Set(sitemapUrls).size,
  sitemapUrls.length,
  "unique sitemap URLs",
);
for (const [source] of retiredPaths) {
  assert.ok(!sitemap.includes(source), `${source} is absent from sitemap`);
}
for (const path of ["/home", "/start-fantasy"]) {
  assert.ok(
    !sitemapUrls.includes(new URL(path, publicOrigin).href),
    `${path} is absent from sitemap`,
  );
}
for (const url of publicUrls) assert.ok(sitemapUrls.includes(url), url);
for (const url of sitemapUrls) {
  const entry = new URL(url);
  assert.ok(
    publicUrls.has(url) ||
      (entry.origin === publicOrigin &&
        /^\/news\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.pathname) &&
        !entry.search &&
        !entry.hash),
    `unexpected sitemap URL ${url}`,
  );
}
const robots = await (await fetch(origin + "/robots.txt")).text();
assert.ok(
  robots.split(/\r?\n/).includes("Sitemap: " + publicOrigin + "/sitemap.xml"),
);
console.log("PASS sitemap and robots");
