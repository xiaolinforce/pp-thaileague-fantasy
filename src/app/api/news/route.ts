import { readNewsSearch } from "@/components/news/news-urls";
import { listMorePublishedNews } from "@/data/news";
import { getRequestLanguage } from "@/lib/i18n/server";
import { isNewsId } from "@/lib/news";

const headers = { "Cache-Control": "private, no-store" };
const cursorDatePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

function validCursorDate(value: string) {
  if (!cursorDatePattern.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString() === `${value.slice(0, 23)}Z`
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("afterId");
  const publishedAt = searchParams.get("afterDate");
  if (!id || !isNewsId(id) || !publishedAt || !validCursorDate(publishedAt)) {
    return Response.json({ error: "invalid_cursor" }, { status: 400, headers });
  }

  const { query, tags } = readNewsSearch({
    q: searchParams.get("q") ?? undefined,
    tag: searchParams.getAll("tag"),
  });
  const language = await getRequestLanguage();
  const feed = await listMorePublishedNews(
    { language, query, tags },
    { id, publishedAt },
  );
  return Response.json(feed, { headers });
}
