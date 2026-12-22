import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { put } from "@vercel/blob";
import type { NewsVideo } from "../news";
import {
  managedNewsSmallVideoPath,
  managedNewsVideoPath,
  newsMediaStoreId,
  newsVideoSetPath,
} from "./news-image-path";
import { newsSmallVideoWidth } from "./news-video-limits";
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

function createVideoUpload(
  upload: VideoUpload,
  secret: string,
  articleId: string,
  actor: string,
) {
  const payload = Buffer.from(JSON.stringify(upload)).toString("base64url");
  const signature = signVideoUpload(payload, secret, articleId, actor);
  return `${payload}.${signature.toString("base64url")}`;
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
    const upload: VideoUpload = {
      url,
      source,
      durationMs,
      frameCount,
      sizeBytes,
      small: null,
      // A staged upload always expires before the cleanup grace period.
      expires: Date.now() + 30 * 60 * 1000,
    };
    return { uploadToken: createVideoUpload(upload, secret, articleId, actor) };
  } catch {
    throw new NewsVideoError("videoUpload");
  }
}

/**
 * Store the card copy of a staged video. The returned token replaces the
 * original's, so a save adopts both files or only the original.
 */
export async function stageNewsSmallVideo(
  articleId: string,
  actor: string,
  uploadToken: unknown,
  file: File,
) {
  const { path, secret, upload } = readVideoUpload(
    uploadToken,
    articleId,
    actor,
  );
  const { durationMs, sizeBytes, width } = await inspectNewsVideo(
    file,
    "upload",
    null,
  );
  if (
    upload.small ||
    width > newsSmallVideoWidth ||
    sizeBytes >= upload.sizeBytes ||
    Math.abs(durationMs - upload.durationMs) > 100
  ) {
    throw new NewsVideoError("videoInvalid");
  }
  try {
    const { url } = await put(path.replace(/\.mp4$/, "-small.mp4"), file, {
      access: "public",
      addRandomSuffix: true,
      contentType: "video/mp4",
      abortSignal: AbortSignal.timeout(10_000),
    });
    // Keep the original's expiry because its cleanup grace period is running.
    const pair = { ...upload, small: { url, sizeBytes } };
    return { uploadToken: createVideoUpload(pair, secret, articleId, actor) };
  } catch {
    throw new NewsVideoError("videoUpload");
  }
}

export function verifyNewsVideoUpload(
  token: unknown,
  articleId: string,
  actor: string,
): NewsVideo {
  const { url, source, durationMs, frameCount, sizeBytes, small } =
    readVideoUpload(token, articleId, actor).upload;
  return { url, source, durationMs, frameCount, sizeBytes, small };
}

function readVideoUpload(token: unknown, articleId: string, actor: string) {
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
  const upload = JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  ) as VideoUpload;
  const path = managedNewsVideoPath(upload.url, storeId);
  const smallPath =
    upload.small && managedNewsSmallVideoPath(upload.small.url, storeId);
  if (
    !path?.startsWith(`videos/news/${articleId}/`) ||
    (upload.small && (!smallPath || newsVideoSetPath(smallPath) !== path)) ||
    upload.expires <= Date.now()
  ) {
    throw new NewsVideoError("videoInvalid");
  }
  return { path, secret, upload };
}
