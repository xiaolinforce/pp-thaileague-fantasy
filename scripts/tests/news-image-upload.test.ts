import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { prepareMediaImage } from "../../src/lib/media/image-storage";
import { mediaImageMaxBytes } from "../../src/lib/media/image-upload";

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
