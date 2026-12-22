import "server-only";

import { BlobNotFoundError, del, head, list } from "@vercel/blob";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import {
  fantasyAdminAuditLog,
  newsArticleClubs,
  newsArticles,
} from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import { withBlobDeadline } from "@/lib/media/blob-deadline";
import {
  managedNewsImagePath,
  managedNewsSmallVideoPath,
  managedNewsVideoPath,
  newsImagePrefix,
  newsVideoPrefix,
  newsVideoSetPath,
  unreferencedNewsMediaPaths,
} from "@/lib/media/news-image-path";
import {
  newsVideoRetentionLimit,
  selectRetainedNewsVideos,
} from "@/lib/media/news-video-retention";

export { newsMediaStoreId } from "@/lib/media/news-image-path";

type Transaction = Parameters<
  Parameters<typeof transactionDb.transaction>[0]
>[0];

const uploadGracePeriodMs = 60 * 60 * 1_000;

export async function lockNewsMedia(tx: Transaction) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('pp-thaileague-fantasy:news-media'))`,
  );
}

// Call while holding the same lock as cleanup to prevent adopting a deleted URL.
export async function newsMediaExists(path: string) {
  try {
    await withBlobDeadline(5_000, (abortSignal) => head(path, { abortSignal }));
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return false;
    throw error;
  }
}

export async function deleteUnreferencedNewsMedia(
  storeId: string,
  candidates: string[],
) {
  if (!candidates.length) return [];

  return transactionDb.transaction(async (tx) => {
    await lockNewsMedia(tx);
    const articles = await tx
      .select({
        imageUrl: newsArticles.imageUrl,
        videoUrl: newsArticles.videoUrl,
        videoSmallUrl: newsArticles.videoSmallUrl,
        sources: newsArticles.sources,
      })
      .from(newsArticles);
    const unused = unreferencedNewsMediaPaths(candidates, articles, storeId);
    if (unused.length) {
      await withBlobDeadline(8_000, (abortSignal) =>
        del(unused, { abortSignal }),
      );
    }
    return unused;
  });
}

/**
 * Return articles beyond the video limit to their still cover. Files stay in
 * the store until the caller has invalidated cached news and runs the sweep.
 */
export async function removeExcessNewsVideos(storeId: string) {
  return transactionDb.transaction(async (tx) => {
    await lockNewsMedia(tx);
    // Unpublishing skips the media lock, so hold the rows while ranking them.
    const articles = await tx
      .select({
        id: newsArticles.id,
        videoUrl: newsArticles.videoUrl,
        videoSmallUrl: newsArticles.videoSmallUrl,
        publishedAt: newsArticles.publishedAt,
        createdAt: newsArticles.createdAt,
      })
      .from(newsArticles)
      .where(isNotNull(newsArticles.videoUrl))
      .for("update");
    const { articlesWithVideo, retainedPaths, removed } =
      selectRetainedNewsVideos(articles, storeId);
    const ids = removed.map(({ article }) => article.id);
    const slugs: string[] = [];
    if (ids.length) {
      const rows = await tx
        .select()
        .from(newsArticles)
        .where(inArray(newsArticles.id, ids));
      const clubs = await tx
        .select({
          articleId: newsArticleClubs.articleId,
          clubId: newsArticleClubs.clubId,
        })
        .from(newsArticleClubs)
        .where(inArray(newsArticleClubs.articleId, ids));
      for (const before of rows) {
        // updatedAt stays: the editorial content did not change, and readers,
        // the sitemap and the admin list use it as the last edit time.
        const [after] = await tx
          .update(newsArticles)
          .set({
            videoUrl: null,
            videoSource: null,
            videoDurationMs: null,
            videoFrameCount: null,
            videoSizeBytes: null,
            videoSmallUrl: null,
            videoSmallSizeBytes: null,
            revision: before.revision + 1,
          })
          .where(
            and(
              eq(newsArticles.id, before.id),
              eq(newsArticles.revision, before.revision),
            ),
          )
          .returning();
        if (!after) throw new Error("News changed during video retention.");
        const clubIds = clubs
          .filter(({ articleId }) => articleId === before.id)
          .map(({ clubId }) => clubId);
        await tx.insert(fantasyAdminAuditLog).values({
          action: "expire_news_article_video",
          entityType: "news_article",
          entityId: before.id,
          reason: `Kept motion for the latest ${newsVideoRetentionLimit} articles with video`,
          changedBy: "system:news-media",
          before: { ...before, clubIds },
          after: { ...after, clubIds },
        });
        slugs.push(before.slug);
      }
    }
    return {
      articlesWithVideo,
      retainedPaths,
      removedPaths: new Set(removed.flatMap(({ paths }) => paths)),
      slugs,
    };
  });
}

type VideoRetention = Pick<
  Awaited<ReturnType<typeof removeExcessNewsVideos>>,
  "retainedPaths" | "removedPaths"
>;

export async function sweepUnusedNewsMedia(
  storeId: string,
  { retainedPaths, removedPaths }: VideoRetention,
) {
  const cutoff = Date.now() - uploadGracePeriodMs;
  const listingEnds = Date.now() + 20_000;
  const batches: Map<string, number>[] = [];
  const videos = new Map<string, { size: number; pending: boolean }>();
  let inspected = 0;
  for (const [prefix, pathFor] of [
    [newsImagePrefix, managedNewsImagePath],
    [
      newsVideoPrefix,
      (url: string, id: string) =>
        managedNewsVideoPath(url, id) ?? managedNewsSmallVideoPath(url, id),
    ],
  ] as const) {
    let cursor: string | undefined;
    do {
      const page = await withBlobDeadline(
        Math.max(0, listingEnds - Date.now()),
        (abortSignal) => list({ prefix, limit: 100, cursor, abortSignal }),
      );
      const candidates = new Map<string, number>();
      for (const { url, pathname, size, uploadedAt } of page.blobs) {
        const managed = pathFor(url, storeId) === pathname;
        // The grace period protects uploads awaiting a save, not files that
        // the video limit has just taken off an article.
        const pending =
          uploadedAt.getTime() >= cutoff && !removedPaths.has(pathname);
        if (managed && !pending) candidates.set(pathname, size);
        if (prefix === newsVideoPrefix) {
          videos.set(pathname, { size, pending: managed && pending });
        }
      }
      inspected += page.blobs.length;
      if (candidates.size) batches.push(candidates);
      if (page.hasMore && (!page.cursor || page.cursor === cursor)) {
        throw new Error("News Blob listing returned an invalid next cursor.");
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }

  const videosBefore = videos.size;
  let deleted = 0;
  let deletedBytes = 0;
  let videosDeleted = 0;
  let videoBytesDeleted = 0;
  for (const candidates of batches) {
    const removed = await deleteUnreferencedNewsMedia(storeId, [
      ...candidates.keys(),
    ]);
    for (const path of removed) {
      const size = candidates.get(path) ?? 0;
      deleted += 1;
      deletedBytes += size;
      if (videos.delete(path)) {
        videosDeleted += 1;
        videoBytesDeleted += size;
      }
    }
  }

  let videoBytesRemaining = 0;
  let videosPending = 0;
  let videosBlocked = 0;
  for (const [path, { size, pending }] of videos) {
    videoBytesRemaining += size;
    if (retainedPaths.has(path)) continue;
    if (pending) videosPending += 1;
    else videosBlocked += 1;
  }
  const videoSetsRemaining = new Set([...videos.keys()].map(newsVideoSetPath))
    .size;
  return {
    inspected,
    deleted,
    deletedBytes,
    videosBefore,
    videosDeleted,
    videoBytesDeleted,
    /** Recent uploads that no ranked article uses yet. */
    videosPending,
    /** Files kept for another reference, or not generated by the app. */
    videosBlocked,
    videosRemaining: videos.size,
    /** An original and its card copy together. */
    videoSetsRemaining,
    videoBytesRemaining,
    videoLimitMet: videoSetsRemaining <= newsVideoRetentionLimit,
  };
}
