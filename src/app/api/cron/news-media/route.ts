import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };

function failure(code: string, status: number) {
  return Response.json({ code, ok: false }, { status, headers });
}

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== "production") {
    return failure("not_found", 404);
  }

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("News media maintenance is missing CRON_SECRET.");
    return failure("maintenance_not_configured", 503);
  }

  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return failure("unauthorized", 401);
  }

  let articleVideosRemoved = 0;
  try {
    const { newsMediaStoreId, removeExcessNewsVideos, sweepUnusedNewsMedia } =
      await import("@/data/news-media");
    const storeId = newsMediaStoreId();
    if (!storeId) {
      console.error("News media maintenance is missing a Blob store.");
      return failure("maintenance_not_configured", 503);
    }

    const retention = await removeExcessNewsVideos(storeId);
    articleVideosRemoved = retention.slugs.length;
    if (articleVideosRemoved) {
      const { PUBLIC_NEWS_CACHE_TAG } = await import("@/data/news");
      // Queue this before deleting files so a failed sweep still refreshes news.
      revalidateTag(PUBLIC_NEWS_CACHE_TAG, { expire: 0 });
      revalidatePath("/");
      revalidatePath("/news");
      for (const slug of retention.slugs) revalidatePath(`/news/${slug}`);
    }

    const counts = {
      articlesWithVideo: retention.articlesWithVideo,
      articleVideosRemoved,
      ...(await sweepUnusedNewsMedia(storeId, retention)),
    };
    const log = JSON.stringify({
      event: "news_media_maintenance_completed",
      ...counts,
    });
    if (counts.videoLimitMet) console.info(log);
    else console.warn(log);
    return Response.json({ ok: true, ...counts }, { headers });
  } catch {
    console.error(
      JSON.stringify({
        event: "news_media_maintenance_failed",
        articleVideosRemoved,
      }),
    );
    return failure("maintenance_failed", 500);
  }
}
