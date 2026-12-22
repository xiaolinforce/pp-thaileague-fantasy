import {
  managedNewsSmallVideoPath,
  managedNewsVideoPath,
  pairedNewsSmallVideoUrl,
} from "./news-image-path";

/**
 * Motion covers kept in the linked store after each scheduled cleanup. An
 * original and its generated card copy count as one.
 */
export const newsVideoRetentionLimit = 200;

type NewsVideoCandidate = {
  id: string;
  videoUrl: string | null;
  videoSmallUrl: string | null;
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
      const smallPath = managedNewsSmallVideoPath(
        pairedNewsSmallVideoUrl(article.videoUrl, article.videoSmallUrl),
        storeId,
      );
      return path ? [{ article, path, smallPath, date }] : [];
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
  const originals = new Set<string>();
  const retainedPaths = new Set<string>();
  const removed: { article: Article; paths: string[] }[] = [];
  for (const { article, path, smallPath } of ranked) {
    const paths = smallPath ? [path, smallPath] : [path];
    if (originals.has(path) || originals.size < limit) {
      originals.add(path);
      for (const kept of paths) retainedPaths.add(kept);
    } else {
      removed.push({ article, paths });
    }
  }
  return { articlesWithVideo: ranked.length, retainedPaths, removed };
}
