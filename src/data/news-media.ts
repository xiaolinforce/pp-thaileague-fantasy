import "server-only";

import { BlobNotFoundError, del, head, list } from "@vercel/blob";
import { sql } from "drizzle-orm";
import { newsArticles } from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import {
  managedNewsImagePath,
  newsImagePrefix,
  unreferencedNewsImagePaths,
} from "@/lib/media/news-image-path";

type Transaction = Parameters<
  Parameters<typeof transactionDb.transaction>[0]
>[0];

const uploadGracePeriodMs = 60 * 60 * 1_000;

export function newsMediaStoreId() {
  return (
    process.env.BLOB_STORE_ID?.trim().replace(/^store_/, "") ||
    process.env.BLOB_READ_WRITE_TOKEN?.trim().split("_")[3] ||
    null
  );
}

export async function lockNewsMedia(tx: Transaction) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('pp-thaileague-fantasy:news-media'))`,
  );
}

// Call while holding the same lock as cleanup to prevent adopting a deleted URL.
export async function newsMediaExists(path: string) {
  try {
    await head(path, { abortSignal: AbortSignal.timeout(5_000) });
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
        sources: newsArticles.sources,
      })
      .from(newsArticles);
    const unused = unreferencedNewsImagePaths(candidates, articles, storeId);
    if (unused.length) {
      await del(unused, { abortSignal: AbortSignal.timeout(8_000) });
    }
    return unused;
  });
}

export async function sweepUnusedNewsMedia(storeId: string) {
  const cutoff = Date.now() - uploadGracePeriodMs;
  const signal = AbortSignal.timeout(20_000);
  const batches: Map<string, number>[] = [];
  let cursor: string | undefined;
  let inspected = 0;
  do {
    const page = await list({
      prefix: newsImagePrefix,
      limit: 100,
      cursor,
      abortSignal: signal,
    });
    const candidates = new Map(
      page.blobs
        .filter(
          (blob) =>
            blob.uploadedAt.getTime() < cutoff &&
            managedNewsImagePath(blob.url, storeId) === blob.pathname,
        )
        .map((blob) => [blob.pathname, blob.size]),
    );
    inspected += page.blobs.length;
    if (candidates.size) batches.push(candidates);
    if (page.hasMore && (!page.cursor || page.cursor === cursor)) {
      throw new Error("News Blob listing returned an invalid next cursor.");
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  let deleted = 0;
  let deletedBytes = 0;
  for (const candidates of batches) {
    const removed = await deleteUnreferencedNewsMedia(storeId, [
      ...candidates.keys(),
    ]);
    deleted += removed.length;
    for (const path of removed) deletedBytes += candidates.get(path) ?? 0;
  }
  return { inspected, deleted, deletedBytes };
}
