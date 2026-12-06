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
    headers: { Cookie: `thai-fantasy-language=${language}` },
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.status, 200, `home ${language}`);
  const html = await response.text();
  assert.match(html, new RegExp(`<html[^>]+lang="${language}"`));
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
  assert.ok(main, `home ${language}: server-rendered content`);
  for (const path of [
    "/rules",
    "/fixtures",
    "/standings",
    "/thai-football",
    "/help",
  ]) {
    assert.ok(
      main.includes(`href="${path}"`),
      `home ${language}: link to ${path}`,
    );
  }
  const heading = main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  assert.ok(heading?.trim(), `home ${language}: server-rendered heading`);
  if (language === "en") {
    assert.doesNotMatch(
      main.replace(/<[^>]*>/g, ""),
      /[\u0E00-\u0E7F]/u,
      "English home content must not wait for hydration to translate",
    );
  } else {
    assert.match(heading, /[\u0E00-\u0E7F]/u, "Thai home heading");
  }
  console.log(`PASS home ${language} is localized before hydration`);
}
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
