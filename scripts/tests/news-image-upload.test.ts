import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { prepareMediaImage } from "../../src/lib/media/image-storage";
import { mediaImageMaxBytes } from "../../src/lib/media/image-upload";
import {
  managedNewsImagePath,
  unreferencedNewsImagePaths,
} from "../../src/lib/media/news-image-path";

test("uploaded images are resized to WebP without embedded metadata", async () => {
  const jpeg = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: "green" },
  })
    .withExif({ IFD0: { Artist: "QA" } })
    .jpeg()
    .toBuffer();
  const result = await prepareMediaImage(
    new File([new Uint8Array(jpeg)], "cover.jpg", { type: "image/jpeg" }),
  );
  const { format, width, height, exif } = await sharp(result).metadata();
  assert.deepEqual(
    { format, width, height, exif },
    {
      format: "webp",
      width: 1600,
      height: 800,
      exif: undefined,
    },
  );
});

test("large news images are encoded directly from the upload at 1440 px", async () => {
  const width = 1800;
  const height = 1000;
  const pixels = Buffer.alloc(width * height);
  let seed = 12345;
  for (let index = 0; index < pixels.length; index++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    pixels[index] = seed >>> 24;
  }
  const png = await sharp(pixels, { raw: { width, height, channels: 1 } })
    .toColourspace("b-w")
    .png()
    .toBuffer();
  const reference = await sharp(png)
    .resize({ width: 1600, height: 1600, fit: "inside" })
    .webp({ quality: 80 })
    .toBuffer();
  assert.ok(reference.length > 300_000);

  const result = await prepareMediaImage(
    new File([new Uint8Array(png)], "detail.png", { type: "image/png" }),
  );
  const expected = await sharp(png)
    .resize({ width: 1440, height: 1440, fit: "inside" })
    .webp({ quality: 80 })
    .toBuffer();
  assert.deepEqual(result, expected);
  assert.ok(result.length < reference.length);
});

test("image validation rejects spoofed content and oversized files", async () => {
  await assert.rejects(
    prepareMediaImage(
      new File(["<svg/>"], "cover.jpg", { type: "image/jpeg" }),
    ),
    { code: "imageInvalid" },
  );
  await assert.rejects(
    prepareMediaImage(
      new File([new Uint8Array(mediaImageMaxBytes + 1)], "cover.jpg", {
        type: "image/jpeg",
      }),
    ),
    { code: "imageTooLarge" },
  );
});

const storeId = "Sketch12";
const blobOrigin = "https://sketch12.public.blob.vercel-storage.com";
const blobDirectory = "images/news/00000000-0000-0000-0000-000000000001";

test("cleanup recognizes only this store's generated news image paths", () => {
  const path = `${blobDirectory}/image-AbCd.webp`;
  assert.equal(
    managedNewsImagePath(
      `${blobOrigin}/${blobDirectory}/image-%41bCd.webp?download=1#image`,
      storeId,
    ),
    path,
  );
  for (const unrelated of [
    `https://another.public.blob.vercel-storage.com/${path}`,
    `https://sketch12.public.blob.vercel-storage.com.example.org/${path}`,
    `${blobOrigin}/${path.replace("/news/", "/players/")}`,
    `${blobOrigin}/${blobDirectory}/manual.webp`,
    `${blobOrigin}/${blobDirectory}/image-%FF.webp`,
  ]) {
    assert.equal(managedNewsImagePath(unrelated, storeId), null);
  }
});

test("cleanup preserves images used by any current article or source link", () => {
  const draft = `${blobDirectory}/image-Draft.webp`;
  const shared = `${blobDirectory}/image-Shared.webp`;
  const replaced = `${blobDirectory}/image-Replaced.webp`;
  assert.deepEqual(
    unreferencedNewsImagePaths(
      [draft, shared, replaced],
      [
        { imageUrl: `${blobOrigin}/${draft}`, sources: [] },
        {
          imageUrl: null,
          sources: [
            {
              nameTh: "",
              nameEn: "",
              url: `${blobOrigin}/${shared}?download=1`,
            },
          ],
        },
      ],
      storeId,
    ),
    [replaced],
  );
});
