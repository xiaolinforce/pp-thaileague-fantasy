import { timingSafeEqual } from "node:crypto";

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

  try {
    const { newsMediaStoreId, sweepUnusedNewsMedia } =
      await import("@/data/news-media");
    const storeId = newsMediaStoreId();
    if (!storeId) {
      console.error("News media maintenance is missing a Blob store.");
      return failure("maintenance_not_configured", 503);
    }

    const { inspected, deleted, deletedBytes } =
      await sweepUnusedNewsMedia(storeId);
    const counts = { inspected, deleted, deletedBytes };
    console.info(
      JSON.stringify({ event: "news_media_maintenance_completed", ...counts }),
    );
    return Response.json({ ok: true, ...counts }, { headers });
  } catch {
    console.error("News media maintenance failed.");
    return failure("maintenance_failed", 500);
  }
}
