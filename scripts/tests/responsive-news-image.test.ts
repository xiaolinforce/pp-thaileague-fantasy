import assert from "node:assert/strict";
import test from "node:test";
import { newsMediaStoreId } from "../../src/lib/media/news-image-path";
import { responsiveNewsImage } from "../../src/lib/responsive-news-image";

// Outside a Next build, the loader's development host check reads the default
// image config, which has no remote patterns; next.config.ts owns that check.
Object.assign(process.env, { NODE_ENV: "test" });

const storeId = "Sketch12";
const blobOrigin = "https://sketch12.public.blob.vercel-storage.com";
const blobDirectory = "images/news/00000000-0000-0000-0000-000000000001";
const sizes = "(width < 48rem) 100vw, 440px";

test("the store ID comes from the linked store or its read-write token", () => {
  assert.equal(
    newsMediaStoreId({ BLOB_STORE_ID: " store_Sketch12 " }),
    "Sketch12",
  );
  assert.equal(
    newsMediaStoreId({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_Sketch12_key" }),
    "Sketch12",
  );
  assert.equal(newsMediaStoreId({}), null);
});

test("only this store's uploads use the Next.js image optimizer", () => {
  const upload = `${blobOrigin}/${blobDirectory}/image-AbCd.webp`;
  const optimized = responsiveNewsImage(upload, sizes, storeId);
  const prefix = `/_next/image?url=${encodeURIComponent(upload)}&w=`;
  assert.ok(optimized);
  assert.ok(optimized.src.startsWith(prefix));
  assert.ok(optimized.srcSet.includes(`${prefix}640&q=75 640w`));

  for (const other of [
    `${upload}?download=1`,
    `https://another.public.blob.vercel-storage.com/${blobDirectory}/image-AbCd.webp`,
    "https://example.com/news/cover.webp",
  ]) {
    assert.equal(responsiveNewsImage(other, sizes, storeId), undefined);
  }
  assert.equal(responsiveNewsImage(upload, sizes, ""), undefined);
});

test("recognized photo CDNs keep their own resized variants", () => {
  const photo = "https://images.pexels.com/photos/1/cover.jpeg";
  const responsive = responsiveNewsImage(photo, sizes, storeId);
  assert.ok(responsive);
  assert.equal(responsive.src, photo);
  assert.ok(responsive.srcSet.includes("w=330"));
});
