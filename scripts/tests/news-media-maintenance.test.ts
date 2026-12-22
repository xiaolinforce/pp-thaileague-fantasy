import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, beforeEach, mock, test } from "node:test";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import "next/dist/server/node-environment-baseline";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { newsArticles } from "../../src/db/schema";
import { selectRetainedNewsVideos } from "../../src/lib/media/news-video-retention";

// Run the real route, Drizzle queries and Blob SDK against an in-memory
// database and a local Blob API. No env files are loaded.
process.env.DATABASE_URL = "postgresql://test:test@example.test/test";
process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_Sketch12_test";
process.env.VERCEL_BLOB_RETRIES = "0";
delete process.env.BLOB_STORE_ID;

const storeId = "Sketch12";
const origin = "https://sketch12.public.blob.vercel-storage.com";
const day = 86_400_000;
const start = Date.UTC(2026, 0, 1);

type Article = typeof newsArticles.$inferSelect;
type Blob = { size: number; uploadedAt: Date };

const uuid = (index: number) =>
  `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const clip = (index: number, name = "Clip") =>
  `videos/news/${uuid(index)}/motion-${name}.mp4`;
const smallClip = (index: number, original = "Clip", name = "Card") =>
  clip(index, `${original}-small-${name}`);
const cover = (index: number) => `images/news/${uuid(index)}/image-Cover.webp`;

let articles: Article[] = [];
let audits: Record<string, unknown>[] = [];
let blobs = new Map<string, Blob>();
let failDelete = false;
let failUpdateAt = 0;
let beforeDelete: (() => void) | undefined;

const old = () => new Date(Date.now() - 2 * day);

/** Higher indexes are newer articles. */
function addArticle(index: number, values: Partial<Article> = {}) {
  const article: Article = {
    id: uuid(index),
    slug: `story-${index}`,
    titleTh: "ข่าว",
    titleEn: "Story",
    bodyTh: "เนื้อหา",
    bodyEn: "Body",
    imageUrl: `${origin}/${cover(index)}`,
    imageAltTh: "",
    imageAltEn: "",
    imageCredit: "",
    videoUrl: `${origin}/${clip(index)}`,
    videoSource: "upload" as Article["videoSource"],
    videoDurationMs: 3000,
    videoFrameCount: null,
    videoSizeBytes: 10,
    videoSmallUrl: null,
    videoSmallSizeBytes: null,
    sources: [],
    includesThailand: false,
    teamCategories: ["other-teams"],
    publishedAt: new Date(start + index * day),
    revision: 4,
    createdAt: new Date(start),
    updatedAt: new Date(start + index * day),
    ...values,
  };
  articles.push(article);
  blobs.set(cover(index), { size: 5, uploadedAt: old() });
  for (const [url, size] of [
    [article.videoUrl, 10],
    [article.videoSmallUrl, 3],
  ] as const) {
    if (url?.startsWith(origin)) {
      blobs.set(url.slice(origin.length + 1), { size, uploadedAt: old() });
    }
  }
  return article;
}

const seed = (count: number) => {
  for (let index = 1; index <= count; index++) addArticle(index);
};

const small = (index: number) => ({
  videoSmallUrl: `${origin}/${smallClip(index)}`,
  videoSmallSizeBytes: 3,
});
const seedPairs = (count: number) => {
  for (let index = 1; index <= count; index++) addArticle(index, small(index));
};

const columns = Object.entries(getTableColumns(newsArticles));
const propFor = new Map(columns.map(([prop, column]) => [column.name, prop]));
const encode = (row: Record<string, unknown>, names: string[]) =>
  names.map((name) => {
    const value = row[propFor.get(name)!];
    if (value instanceof Date) return value.toISOString();
    if (name === "team_categories") return `{${(value as string[]).join(",")}}`;
    return value;
  });
const quoted = (text: string) =>
  [...text.matchAll(/"(\w+)"(?!\.)/g)].map((match) => match[1]);

const database = drizzle(async (query, params) => {
  if (query.includes("pg_advisory_xact_lock")) return { rows: [] };
  if (query.startsWith('select "article_id"')) {
    return { rows: articles.map(({ id }) => [id, uuid(900)]) };
  }
  if (query.startsWith("select")) {
    const names = quoted(query.slice(0, query.indexOf(" from ")));
    let rows = articles;
    if (query.includes('"video_url" is not null')) {
      assert.match(query, /for update$/);
      rows = rows.filter(({ videoUrl }) => videoUrl);
    } else if (query.includes(" where ")) {
      rows = rows.filter(({ id }) => params.includes(id));
    }
    return { rows: rows.map((row) => encode(row, names)) };
  }
  if (query.startsWith('update "news_articles"')) {
    if (failUpdateAt && --failUpdateAt === 0) throw new Error("database down");
    const [assignments, rest] = query.split(" where ");
    const set = quoted(assignments.slice(assignments.indexOf(" set ")));
    const [id, revision] = params.slice(set.length);
    const row = articles.find(
      (article) => article.id === id && article.revision === revision,
    );
    if (!row) return { rows: [] };
    set.forEach((name, index) => {
      Object.assign(row, { [propFor.get(name)!]: params[index] });
    });
    const names = quoted(rest.slice(rest.indexOf(" returning ")));
    return { rows: [encode(row, names)] };
  }
  if (query.startsWith('insert into "fantasy_admin_audit_log"')) {
    const json = params.filter(
      (value) => typeof value === "string" && value.startsWith("{"),
    ) as string[];
    audits.push({
      action: params[0],
      entityId: params[2],
      before: JSON.parse(json[0]),
      after: JSON.parse(json[1]),
    });
    return { rows: [] };
  }
  throw new Error(`Unexpected query: ${query}`);
});

const server = createServer((request, response) => {
  const reply = (status: number, body: unknown) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (request.method === "GET") {
    const url = new URL(request.url!, "http://localhost");
    const offset = Number(url.searchParams.get("cursor") ?? 0);
    const limit = Number(url.searchParams.get("limit"));
    const found = [...blobs]
      .filter(([path]) => path.startsWith(url.searchParams.get("prefix")!))
      .sort(([a], [b]) => (a < b ? -1 : 1));
    const hasMore = found.length > offset + limit;
    reply(200, {
      hasMore,
      cursor: hasMore ? String(offset + limit) : undefined,
      blobs: found.slice(offset, offset + limit).map(([pathname, blob]) => ({
        pathname,
        url: `${origin}/${pathname}`,
        downloadUrl: `${origin}/${pathname}?download=1`,
        etag: "etag",
        ...blob,
      })),
    });
    return;
  }
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    if (failDelete) {
      reply(400, { error: { code: "bad_request", message: "failed" } });
      return;
    }
    for (const path of JSON.parse(body).urls) blobs.delete(path);
    reply(200, {});
  });
});

let media: typeof import("../../src/data/news-media");
let transactions = 0;
before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${address.port}`;

  const { transactionDb } = await import("../../src/db/transaction");
  media = await import("../../src/data/news-media");
  // Keep in-memory writes only when the callback succeeds.
  mock.method(
    transactionDb,
    "transaction",
    async (run: (tx: unknown) => Promise<unknown>) => {
      if (++transactions > 1) beforeDelete?.();
      const saved = structuredClone({ articles, audits });
      try {
        return await run(database);
      } catch (error) {
        ({ articles, audits } = saved);
        throw error;
      }
    },
  );
});
after(() => {
  server.close();
  server.closeAllConnections();
});

beforeEach(() => {
  articles = [];
  audits = [];
  blobs = new Map();
  failDelete = false;
  failUpdateAt = 0;
  beforeDelete = undefined;
  transactions = 0;
});

async function maintain() {
  transactions = 0;
  const retention = await media.removeExcessNewsVideos(storeId);
  return {
    ...retention,
    ...(await media.sweepUnusedNewsMedia(storeId, retention)),
  };
}
const storedVideos = () =>
  [...blobs.keys()].filter((path) => path.startsWith("videos/"));
const withVideo = () => articles.filter(({ videoUrl }) => videoUrl);

for (const count of [0, 30, 199, 200]) {
  test(`${count} videos are all kept`, async () => {
    seed(count);
    const result = await maintain();
    assert.equal(withVideo().length, count);
    assert.equal(storedVideos().length, count);
    assert.equal(audits.length, 0);
    assert.equal(result.deleted, 0);
    assert.equal(result.videosRemaining, count);
    assert.equal(result.videoLimitMet, true);
  });
}

for (const count of [201, 250]) {
  test(`${count} videos are reduced to the newest 200`, async () => {
    seed(count);
    const original = structuredClone(articles);
    const excess = count - 200;
    const result = await maintain();
    assert.deepEqual(
      withVideo().map(({ id }) => id),
      original.slice(excess).map(({ id }) => id),
    );
    assert.equal(storedVideos().length, 200);
    for (let index = 0; index < count; index++) {
      assert.deepEqual(
        articles[index],
        index < excess
          ? {
              ...original[index],
              videoUrl: null,
              videoSource: null,
              videoDurationMs: null,
              videoFrameCount: null,
              videoSizeBytes: null,
              videoSmallUrl: null,
              videoSmallSizeBytes: null,
              revision: 5,
            }
          : original[index],
      );
      assert.ok(blobs.has(cover(index + 1)));
      assert.equal(blobs.has(clip(index + 1)), index >= excess);
    }
    assert.equal(audits.length, excess);
    assert.equal(audits[0].action, "expire_news_article_video");
    assert.deepEqual((audits[0].before as { clubIds: string[] }).clubIds, [
      uuid(900),
    ]);
    assert.deepEqual(
      {
        articlesWithVideo: result.articlesWithVideo,
        videosBefore: result.videosBefore,
        videosDeleted: result.videosDeleted,
        videoBytesDeleted: result.videoBytesDeleted,
        videosRemaining: result.videosRemaining,
        videoBytesRemaining: result.videoBytesRemaining,
        videosPending: result.videosPending,
        videosBlocked: result.videosBlocked,
        videoLimitMet: result.videoLimitMet,
      },
      {
        articlesWithVideo: count,
        videosBefore: count,
        videosDeleted: excess,
        videoBytesDeleted: excess * 10,
        videosRemaining: 200,
        videoBytesRemaining: 2000,
        videosPending: 0,
        videosBlocked: 0,
        videoLimitMet: true,
      },
    );

    const repeated = await maintain();
    assert.equal(repeated.deleted, 0);
    assert.equal(repeated.slugs.length, 0);
    assert.equal(storedVideos().length, 200);
  });
}

test("article dates decide the order, not upload times", async () => {
  seed(201);
  // The oldest story has the newest file; the newest story the oldest file.
  blobs.get(clip(1))!.uploadedAt = new Date();
  blobs.get(clip(201))!.uploadedAt = new Date(start);
  await maintain();
  assert.ok(!blobs.has(clip(1)));
  assert.ok(blobs.has(clip(201)));
});

test("articles without a managed video do not use a place", async () => {
  seed(200);
  for (let index = 201; index <= 260; index++) {
    addArticle(index, { videoUrl: null });
  }
  addArticle(261, {
    videoUrl: `https://other.public.blob.vercel-storage.com/${clip(261)}`,
  });
  const result = await maintain();
  assert.equal(result.articlesWithVideo, 200);
  assert.equal(result.slugs.length, 0);
  assert.equal(storedVideos().length, 200);
});

test("drafts use their creation date and equal dates use the ID", () => {
  const date = new Date(start);
  const item = (index: number, publishedAt: Date | null, createdAt = date) => ({
    id: uuid(index),
    videoUrl: `${origin}/${clip(index)}`,
    videoSmallUrl: null,
    publishedAt,
    createdAt,
  });
  const articles = [
    item(1, date),
    item(2, date),
    item(3, date),
    item(4, null, new Date(start + day)),
    item(5, null, new Date(start - day)),
  ];
  for (const order of [articles, articles.toReversed()]) {
    const { removed } = selectRetainedNewsVideos(order, storeId, 3);
    assert.deepEqual(
      removed.map(({ article }) => article.id),
      [uuid(1), uuid(5)],
    );
  }
});

test("a shared file counts once and stays while a kept article uses it", async () => {
  seed(200);
  addArticle(0, { videoUrl: `${origin}/${clip(200)}` });
  const result = await maintain();
  assert.equal(result.articlesWithVideo, 201);
  assert.equal(result.slugs.length, 0);
  assert.equal(storedVideos().length, 200);
});

test("a source link keeps the file and the limit is reported as missed", async () => {
  seed(201);
  articles[200].sources = [
    { nameTh: "", nameEn: "", url: `${origin}/${clip(1)}` },
  ];
  const result = await maintain();
  assert.equal(articles[0].videoUrl, null);
  assert.ok(blobs.has(clip(1)));
  assert.equal(result.videosBlocked, 1);
  assert.equal(result.videosRemaining, 201);
  assert.equal(result.videoLimitMet, false);
});

test("recent uploads, covers and unknown files are left alone", async () => {
  seed(200);
  const recent = clip(1, "Recent");
  const stale = clip(1, "Stale");
  blobs.set(recent, { size: 7, uploadedAt: new Date() });
  blobs.set(stale, { size: 8, uploadedAt: old() });
  blobs.set("videos/news/manual.mp4", { size: 9, uploadedAt: old() });
  blobs.set("images/players/manual.webp", { size: 9, uploadedAt: old() });
  const result = await maintain();
  assert.ok(blobs.has(recent));
  assert.ok(!blobs.has(stale));
  assert.ok(blobs.has("videos/news/manual.mp4"));
  assert.ok(blobs.has("images/players/manual.webp"));
  assert.ok(blobs.has(cover(1)));
  assert.equal(result.videoBytesDeleted, 8);
  assert.equal(result.videosPending, 1);
  assert.equal(result.videosBlocked, 1);
  assert.equal(result.videoLimitMet, false);
});

test("an article past the limit loses both of its video files", async () => {
  seedPairs(201);
  // A copy added long after its article must not wait for the grace period.
  blobs.get(smallClip(1))!.uploadedAt = new Date();
  const result = await maintain();
  assert.equal(articles[0].videoUrl, null);
  assert.equal(articles[0].videoSmallUrl, null);
  assert.equal(articles[0].videoSmallSizeBytes, null);
  assert.equal(articles[0].revision, 5);
  assert.ok(!blobs.has(clip(1)));
  assert.ok(!blobs.has(smallClip(1)));
  for (let index = 2; index <= 201; index++) {
    assert.ok(blobs.has(clip(index)));
    assert.ok(blobs.has(smallClip(index)));
  }
  assert.equal(result.videosDeleted, 2);
  assert.equal(result.videoBytesDeleted, 13);
  assert.equal(result.videosRemaining, 400);
  assert.equal(result.videoSetsRemaining, 200);
  assert.equal(result.videosPending, 0);
  assert.equal(result.videosBlocked, 0);
  assert.equal(result.videoLimitMet, true);
  assert.equal((await maintain()).deleted, 0);
});

test("a failed delete leaves both files for the next run", async () => {
  seedPairs(201);
  failDelete = true;
  await assert.rejects(maintain());
  assert.equal(articles[0].videoSmallUrl, null);
  assert.equal(storedVideos().length, 402);
  failDelete = false;
  await maintain();
  assert.equal(storedVideos().length, 400);
});

test("card copies that no article uses are removed after an hour", async () => {
  addArticle(1, small(1));
  addArticle(2);
  const abandoned = smallClip(1, "Clip", "Abandoned");
  const recent = smallClip(2, "Clip", "Recent");
  const replaced = smallClip(2, "Replaced");
  blobs.set(abandoned, { size: 3, uploadedAt: old() });
  blobs.set(recent, { size: 3, uploadedAt: new Date() });
  blobs.set(replaced, { size: 3, uploadedAt: old() });
  // An older app version can replace the video and leave the old copy's URL.
  articles[1].videoSmallUrl = `${origin}/${replaced}`;
  const result = await maintain();
  assert.deepEqual(
    storedVideos().sort(),
    [clip(1), smallClip(1), clip(2), recent].sort(),
  );
  assert.equal(result.videosPending, 1);
  assert.equal(result.videoSetsRemaining, 2);
});

test("a database failure changes nothing and a rerun recovers", async () => {
  seed(205);
  const original = structuredClone(articles);
  failUpdateAt = 3;
  await assert.rejects(maintain());
  assert.deepEqual(articles, original);
  assert.equal(audits.length, 0);
  assert.equal(storedVideos().length, 205);
  await maintain();
  assert.equal(storedVideos().length, 200);
});

test("a Blob failure leaves no article pointing at a removed file", async () => {
  seed(203);
  failDelete = true;
  await assert.rejects(maintain());
  assert.equal(withVideo().length, 200);
  assert.equal(storedVideos().length, 203);
  failDelete = false;
  const result = await maintain();
  assert.equal(result.videosDeleted, 3);
  assert.equal(result.videosRemaining, 200);
  assert.equal(withVideo().length, 200);
});

test("an unreachable Blob API releases the cleanup at its deadline", async () => {
  seed(1);
  const api = process.env.VERCEL_BLOB_API_URL;
  process.env.VERCEL_BLOB_API_URL = "http://127.0.0.1:9";
  process.env.VERCEL_BLOB_RETRIES = "10";
  const started = Date.now();
  try {
    await assert.rejects(
      media.deleteUnreferencedNewsMedia(storeId, [clip(1, "Stale")]),
      /timed out/,
    );
    assert.ok(Date.now() - started < 10_000);
  } finally {
    process.env.VERCEL_BLOB_API_URL = api;
    process.env.VERCEL_BLOB_RETRIES = "0";
  }
});

test("a save during the run keeps the file it adopted", async () => {
  seed(201);
  beforeDelete = () => {
    articles[0].videoUrl = `${origin}/${clip(1)}`;
  };
  const result = await maintain();
  assert.ok(blobs.has(clip(1)));
  assert.equal(result.videosBlocked, 1);
  assert.equal(result.videoLimitMet, false);
});

test("the route authorizes first, then refreshes news and logs the result", async (t) => {
  const { POST } = await import("../../src/app/api/cron/news-media/route");
  const lines: string[] = [];
  for (const level of ["info", "warn", "error"] as const) {
    t.mock.method(console, level, (line: string) => lines.push(line));
  }
  const store = {
    route: "/api/cron/news-media",
    incrementalCache: {},
    pendingRevalidatedTags: [] as { tag: string }[],
  };
  const call = (secret: string) =>
    workAsyncStorage.run(store as never, () =>
      POST(
        new Request("http://localhost/api/cron/news-media", {
          method: "POST",
          headers: { authorization: `Bearer ${secret}` },
        }),
      ),
    );
  seed(201);

  process.env.CRON_SECRET = "cron-test";
  process.env.VERCEL_ENV = "preview";
  assert.equal((await call("cron-test")).status, 404);
  process.env.VERCEL_ENV = "production";
  assert.equal((await call("wrong")).status, 401);
  assert.equal(transactions, 0);

  failDelete = true;
  assert.equal((await call("cron-test")).status, 500);
  assert.deepEqual(JSON.parse(lines.at(-1)!), {
    event: "news_media_maintenance_failed",
    articleVideosRemoved: 1,
  });
  const tags = store.pendingRevalidatedTags.map(({ tag }) => tag);
  assert.ok(tags.includes("public-news"));
  assert.ok(tags.some((tag) => tag.endsWith("/news/story-1")));

  failDelete = false;
  const response = await call("cron-test");
  assert.equal(response.status, 200);
  const { ok, ...counts } = await response.json();
  assert.equal(ok, true);
  assert.equal(counts.videosDeleted, 1);
  assert.deepEqual(JSON.parse(lines.at(-1)!), {
    event: "news_media_maintenance_completed",
    ...counts,
  });
});
