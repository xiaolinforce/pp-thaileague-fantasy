import { managedNewsVideoPath } from "./news-image-path";

/** Motion covers kept in the linked store after each scheduled cleanup. */
export const newsVideoRetentionLimit = 200;

type NewsVideoCandidate = {
  id: string;
  videoUrl: string | null;
  publishedAt: Date | null;
  createdAt: Date;
};

/**
 * Keep the files used by the newest articles, ranked by article date rather
 * than upload time. An older article sharing a kept file stays playable.
 */
export function selectRetainedNewsVideos<Article extends NewsVideoCandidate>(
  articles: Article[],
  storeId: string,
  limit = newsVideoRetentionLimit,
) {
  const ranked = articles
    .flatMap((article) => {
      const path = managedNewsVideoPath(article.videoUrl, storeId);
      const date = (article.publishedAt ?? article.createdAt).getTime();
      return path ? [{ article, path, date }] : [];
    })
    .sort(
      (a, b) =>
        b.date - a.date ||
        (a.article.id < b.article.id
          ? 1
          : a.article.id > b.article.id
            ? -1
            : 0),
    );
  const retainedPaths = new Set<string>();
  const removed: { article: Article; path: string }[] = [];
  for (const { article, path } of ranked) {
    if (retainedPaths.has(path)) continue;
    if (retainedPaths.size < limit) retainedPaths.add(path);
    else removed.push({ article, path });
  }
  return { articlesWithVideo: ranked.length, retainedPaths, removed };
}
