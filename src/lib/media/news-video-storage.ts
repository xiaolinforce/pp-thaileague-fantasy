import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { put } from "@vercel/blob";
import type { NewsVideo } from "../news";
import { managedNewsVideoPath, newsMediaStoreId } from "./news-image-path";
import { inspectNewsVideo, NewsVideoError } from "./news-video-validation";

export { inspectNewsVideo, NewsVideoError } from "./news-video-validation";

type VideoUpload = NewsVideo & { expires: number };

function signVideoUpload(
  payload: string,
  secret: string,
  articleId: string,
  actor: string,
) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["news-video-v1", articleId, actor, payload]))
    .digest();
}

export async function stageNewsVideo(
  articleId: string,
  actor: string,
  source: NewsVideo["source"],
  frameCount: number | null,
  file: File,
) {
  const metadata = await inspectNewsVideo(file, source, frameCount);
  const secret = process.env.BETTER_AUTH_SECRET;
  const storeId = newsMediaStoreId();
  if (!secret || !storeId) throw new NewsVideoError("videoUpload");
  try {
    const { url } = await put(`videos/news/${articleId}/motion.mp4`, file, {
      access: "public",
      addRandomSuffix: true,
      contentType: "video/mp4",
      abortSignal: AbortSignal.timeout(10_000),
    });
    const { durationMs, sizeBytes } = metadata;
    const video = { url, source, durationMs, frameCount, sizeBytes };
    const payload = Buffer.from(
      JSON.stringify({
        ...video,
        // A staged upload always expires before the cleanup grace period.
        expires: Date.now() + 30 * 60 * 1000,
      }),
    ).toString("base64url");
    const signature = signVideoUpload(payload, secret, articleId, actor);
    return {
      uploadToken: `${payload}.${signature.toString("base64url")}`,
      video,
    };
  } catch {
    throw new NewsVideoError("videoUpload");
  }
}

export function verifyNewsVideoUpload(
  token: unknown,
  articleId: string,
  actor: string,
) {
  const secret = process.env.BETTER_AUTH_SECRET;
  const storeId = newsMediaStoreId();
  if (typeof token !== "string" || token.length > 2048 || !secret || !storeId) {
    throw new NewsVideoError("videoInvalid");
  }
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) {
    throw new NewsVideoError("videoInvalid");
  }
  const supplied = Buffer.from(signature, "base64url");
  const expected = signVideoUpload(payload, secret, articleId, actor);
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    throw new NewsVideoError("videoInvalid");
  }
  const { expires, ...video } = JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  ) as VideoUpload;
  const path = managedNewsVideoPath(video.url, storeId);
  if (!path?.startsWith(`videos/news/${articleId}/`) || expires <= Date.now()) {
    throw new NewsVideoError("videoInvalid");
  }
  return video;
}
