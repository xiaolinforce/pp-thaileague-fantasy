import type { NewsSource } from "../news";

export const newsImagePrefix = "images/news/";

const newsImagePath =
  /^images\/news\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/image-[a-z0-9]+\.webp$/i;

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
    return newsImagePath.test(path) ? path : null;
  } catch {
    return null;
  }
}

type NewsMediaReferences = { imageUrl: string | null; sources: NewsSource[] };

export function newsMediaPaths(article: NewsMediaReferences, storeId: string) {
  const paths = new Set<string>();
  for (const url of [
    article.imageUrl,
    ...article.sources.map(({ url }) => url),
  ]) {
    const path = managedNewsImagePath(url, storeId);
    if (path) paths.add(path);
  }
  return paths;
}

export function unreferencedNewsImagePaths(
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
