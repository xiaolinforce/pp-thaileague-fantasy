import { thailandNewsTags, type NewsFeedCursor } from "../../lib/news.ts";

export type NewsSearch = { query: string; tags: string[]; page: number };

export type NewsSearchParams = Record<string, string | string[] | undefined>;

function normalizedTags(tags: string[]) {
  return [...new Set(tags.filter((tag) => tag && tag.length <= 120))].sort();
}

export function readNewsSearch({ q, tag, page }: NewsSearchParams): NewsSearch {
  const pageNumber = typeof page === "string" ? Number(page) : 1;
  const tags = typeof tag === "string" ? [tag] : (tag ?? []);
  return {
    query: typeof q === "string" ? q.trim().slice(0, 120) : "",
    tags: normalizedTags(
      tags.flatMap((key) =>
        key === "thailand" ? thailandNewsTags.map((tag) => tag.key) : [key],
      ),
    ),
    page: Number.isSafeInteger(pageNumber) && pageNumber >= 1 ? pageNumber : 1,
  };
}

function newsParams({ query = "", tags = [], page = 1 }: Partial<NewsSearch>) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  for (const tag of normalizedTags(tags)) params.append("tag", tag);
  if (page > 1) params.set("page", String(page));
  return params;
}

export function newsHref(search: Partial<NewsSearch> = {}, slug?: string) {
  const path = slug ? `/news/${encodeURIComponent(slug)}` : "/news";
  const params = newsParams(search);
  return params.size ? `${path}?${params}` : path;
}

export function newsFeedHref(
  { query, tags }: NewsSearch,
  cursor: NewsFeedCursor,
) {
  const params = newsParams({ query, tags });
  params.set("afterId", cursor.id);
  params.set("afterDate", cursor.publishedAt);
  return `/api/news?${params}`;
}
