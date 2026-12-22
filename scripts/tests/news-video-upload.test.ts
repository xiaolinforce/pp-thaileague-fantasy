import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import {
  managedNewsSmallVideoPath,
  managedNewsVideoPath,
  pairedNewsSmallVideoUrl,
  unreferencedNewsMediaPaths,
} from "../../src/lib/media/news-image-path";

// Stage real clips through the Blob SDK against a local Blob API.
process.env.BETTER_AUTH_SECRET = "news-video-test";
process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_Sketch12_test";
process.env.VERCEL_BLOB_RETRIES = "0";
delete process.env.BLOB_STORE_ID;

const storeId = "Sketch12";
const origin = "https://sketch12.public.blob.vercel-storage.com";
const article = "00000000-0000-4000-8000-000000000001";
const otherArticle = "00000000-0000-4000-8000-000000000002";
let uploads = 0;
let failUpload = false;

const server = createServer((request, response) => {
  request.resume();
  request.on("end", () => {
    const requested = new URL(
      request.url!,
      "http://localhost",
    ).searchParams.get("pathname")!;
    const pathname = requested.replace(/\.mp4$/, `-Rand${++uploads}.mp4`);
    response.writeHead(failUpload ? 400 : 200, {
      "content-type": "application/json",
    });
    response.end(
      JSON.stringify(
        failUpload
          ? { error: { code: "bad_request", message: "failed" } }
          : { url: `${origin}/${pathname}`, pathname },
      ),
    );
  });
});

let storage: typeof import("../../src/lib/media/news-video-storage");
before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${address.port}`;
  storage = await import("../../src/lib/media/news-video-storage");
});
after(() => {
  server.close();
  server.closeAllConnections();
});

async function clip(name: string) {
  const url = new URL(`./fixtures/news-motion-${name}.mp4`, import.meta.url);
  return new File([new Uint8Array(await readFile(url))], "clip.mp4", {
    type: "video/mp4",
  });
}
const stageMain = async (id = article, actor = "editor", name = "720p") =>
  (await storage.stageNewsVideo(id, actor, "upload", null, await clip(name)))
    .uploadToken;

test("a card copy is stored under its original and saved with it", async () => {
  const mainToken = await stageMain();
  const main = storage.verifyNewsVideoUpload(mainToken, article, "editor");
  assert.equal(main.small, null);
  assert.ok(managedNewsVideoPath(main.url, storeId));

  const small = await clip("360p");
  const { uploadToken } = await storage.stageNewsSmallVideo(
    article,
    "editor",
    mainToken,
    small,
  );
  const pair = storage.verifyNewsVideoUpload(uploadToken, article, "editor");
  assert.equal(pair.url, main.url);
  assert.equal(pair.small?.sizeBytes, small.size);
  assert.ok(managedNewsSmallVideoPath(pair.small!.url, storeId));
  assert.equal(
    pairedNewsSmallVideoUrl(pair.url, pair.small!.url),
    pair.small!.url,
  );
});

test("a card copy cannot join another article, editor or video", async () => {
  const token = await stageMain();
  const small = await clip("360p");
  const invalid = { code: "videoInvalid" };
  const stored = uploads;
  await assert.rejects(
    storage.stageNewsSmallVideo(otherArticle, "editor", token, small),
    invalid,
  );
  await assert.rejects(
    storage.stageNewsSmallVideo(article, "another", token, small),
    invalid,
  );
  await assert.rejects(
    storage.stageNewsSmallVideo(article, "editor", `${token}x`, small),
    invalid,
  );
  // Different length, full resolution, and no byte saving.
  for (const [main, name] of [
    [token, "360p-long"],
    [token, "720p"],
    [await stageMain(article, "editor", "360p"), "360p"],
  ]) {
    await assert.rejects(
      storage.stageNewsSmallVideo(article, "editor", main, await clip(name)),
      invalid,
    );
  }
  assert.equal(uploads, stored + 1);

  const { uploadToken } = await storage.stageNewsSmallVideo(
    article,
    "editor",
    token,
    small,
  );
  assert.throws(
    () => storage.verifyNewsVideoUpload(uploadToken, otherArticle, "editor"),
    invalid,
  );
});

test("a failed card copy leaves the original ready to save", async () => {
  const token = await stageMain();
  failUpload = true;
  try {
    await assert.rejects(
      storage.stageNewsSmallVideo(article, "editor", token, await clip("360p")),
      { code: "videoUpload" },
    );
  } finally {
    failUpload = false;
  }
  const video = storage.verifyNewsVideoUpload(token, article, "editor");
  assert.equal(video.small, null);
});

test("cards ignore a copy left behind by a replaced video", () => {
  const directory = `${origin}/videos/news/${article}`;
  const current = `${directory}/motion-New.mp4`;
  const copy = `${directory}/motion-New-small-Card.mp4`;
  const stale = `${directory}/motion-Old-small-Card.mp4`;
  assert.equal(pairedNewsSmallVideoUrl(current, copy), copy);
  assert.equal(pairedNewsSmallVideoUrl(current, stale), null);
  assert.equal(pairedNewsSmallVideoUrl(current, null), null);
  assert.equal(pairedNewsSmallVideoUrl(null, copy), null);

  const path = (url: string) => url.slice(origin.length + 1);
  assert.deepEqual(
    unreferencedNewsMediaPaths(
      [path(current), path(copy), path(stale)],
      [{ imageUrl: null, videoUrl: current, videoSmallUrl: copy, sources: [] }],
      storeId,
    ),
    [path(stale)],
  );
  assert.deepEqual(
    unreferencedNewsMediaPaths(
      [path(stale)],
      [
        {
          imageUrl: null,
          videoUrl: current,
          videoSmallUrl: stale,
          sources: [],
        },
      ],
      storeId,
    ),
    [path(stale)],
  );
});
