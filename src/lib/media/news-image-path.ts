import type { NewsSource } from "../news";

export const newsImagePrefix = "images/news/";
export const newsVideoPrefix = "videos/news/";

const newsImagePath =
  /^images\/news\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/image-[a-z0-9]+\.webp$/i;
const newsVideoPath =
  /^videos\/news\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/motion-[a-z0-9]+\.mp4$/i;
// The name carries the original's suffix so a copy cannot outlive its pair.
const newsSmallVideoPath =
  /^(videos\/news\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/motion-[a-z0-9]+)-small-[a-z0-9]+\.mp4$/i;

export function newsMediaStoreId(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return (
    env.BLOB_STORE_ID?.trim().replace(/^store_/, "") ||
    env.BLOB_READ_WRITE_TOKEN?.trim().split("_")[3] ||
    null
  );
}

export function newsMediaHost(storeId: string) {
  return `${storeId.toLowerCase()}.public.blob.vercel-storage.com`;
}

export function managedNewsImagePath(
  value: string | null,
  storeId: string,
): string | null {
  return managedBlobPath(value, storeId, newsImagePath);
}

function managedBlobPath(
  value: string | null,
  storeId: string,
  pathname: RegExp,
): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = newsMediaHost(storeId);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.host !== host ||
      url.username ||
      url.password
    ) {
      return null;
    }
    const path = decodeURIComponent(url.pathname.slice(1));
    return pathname.test(path) ? path : null;
  } catch {
    return null;
  }
}

export function managedNewsVideoPath(value: string | null, storeId: string) {
  return managedBlobPath(value, storeId, newsVideoPath);
}

export function managedNewsSmallVideoPath(
  value: string | null,
  storeId: string,
) {
  return managedBlobPath(value, storeId, newsSmallVideoPath);
}

/** The original's path for a generated copy, or the path itself. */
export function newsVideoSetPath(path: string) {
  const original = newsSmallVideoPath.exec(path)?.[1];
  return original ? `${original}.mp4` : path;
}

/**
 * Return the copy only while it belongs to the article's current video. An
 * older app version can replace the video without clearing the copy's columns.
 */
export function pairedNewsSmallVideoUrl(
  videoUrl: string | null | undefined,
  smallUrl: string | null | undefined,
) {
  return videoUrl?.endsWith(".mp4") &&
    smallUrl?.startsWith(`${videoUrl.slice(0, -4)}-small-`)
    ? smallUrl
    : null;
}

export function isManagedNewsCover(
  url: string | null,
  articleId: string,
  storeId: string | null | undefined,
) {
  if (!url || !storeId) return false;
  const path = managedNewsImagePath(url, storeId);
  return (
    !!path &&
    path.startsWith(`${newsImagePrefix}${articleId}/`) &&
    url === `https://${newsMediaHost(storeId)}/${path}`
  );
}

type NewsMediaReferences = {
  imageUrl: string | null;
  videoUrl?: string | null;
  videoSmallUrl?: string | null;
  sources: NewsSource[];
};

export function newsMediaPaths(article: NewsMediaReferences, storeId: string) {
  const paths = new Set<string>();
  for (const url of [
    article.imageUrl,
    article.videoUrl ?? null,
    pairedNewsSmallVideoUrl(article.videoUrl, article.videoSmallUrl),
    ...article.sources.map(({ url }) => url),
  ]) {
    const path =
      managedNewsImagePath(url, storeId) ??
      managedNewsVideoPath(url, storeId) ??
      managedNewsSmallVideoPath(url, storeId);
    if (path) paths.add(path);
  }
  return paths;
}

export function unreferencedNewsMediaPaths(
  candidates: string[],
  articles: NewsMediaReferences[],
  storeId: string,
) {
  const referenced = new Set<string>();
  for (const article of articles) {
    for (const path of newsMediaPaths(article, storeId)) referenced.add(path);
  }
  return candidates.filter((path) => !referenced.has(path));
}
