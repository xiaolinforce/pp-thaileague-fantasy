import "server-only";

import { del, put } from "@vercel/blob";
import sharp from "sharp";
import { mediaImageInputTypes, mediaImageMaxBytes } from "./image-upload";

type MediaImageCollection = "news";

export class MediaImageError extends Error {
  constructor(readonly code: "imageTooLarge" | "imageInvalid" | "imageUpload") {
    super(code);
  }
}

export async function prepareMediaImage(file: File): Promise<Buffer> {
  if (file.size > mediaImageMaxBytes) {
    throw new MediaImageError("imageTooLarge");
  }
  if (!file.size) throw new MediaImageError("imageInvalid");

  try {
    const image = sharp(await file.arrayBuffer(), {
      limitInputPixels: 24_000_000,
      failOn: "warning",
    });
    const { mediaType } = await image.metadata();
    if (!mediaType || !mediaImageInputTypes.includes(mediaType)) {
      throw new MediaImageError("imageInvalid");
    }
    return await image
      .autoOrient()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new MediaImageError("imageInvalid");
  }
}

export async function uploadMediaImage(
  collection: MediaImageCollection,
  ownerId: string,
  file: File,
): Promise<string> {
  const image = await prepareMediaImage(file);
  try {
    const { url } = await put(
      `images/${collection}/${ownerId}/image.webp`,
      image,
      {
        access: "public",
        addRandomSuffix: true,
        contentType: "image/webp",
        abortSignal: AbortSignal.timeout(10_000),
      },
    );
    return url;
  } catch {
    throw new MediaImageError("imageUpload");
  }
}

// Accept only the URL returned by the current upload, never a submitted URL.
export async function discardNewMediaImage(url: string) {
  try {
    await del(url, { abortSignal: AbortSignal.timeout(5_000) });
  } catch {
    console.warn("Could not remove an image from an unsuccessful save.");
  }
}
