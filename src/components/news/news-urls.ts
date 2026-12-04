export type NewsSearch = { query: string; tag: string; page: number };

export type NewsSearchParams = Record<string, string | string[] | undefined>;

export function readNewsSearch({ q, tag, page }: NewsSearchParams): NewsSearch {
  const pageNumber = typeof page === "string" ? Number(page) : 1;
  return {
    query: typeof q === "string" ? q.trim().slice(0, 120) : "",
    tag: typeof tag === "string" && tag.length <= 120 ? tag : "",
    page: Number.isSafeInteger(pageNumber) && pageNumber >= 1 ? pageNumber : 1,
  };
}

export function newsHref(
  { query = "", tag = "", page = 1 }: Partial<NewsSearch> = {},
  slug?: string,
) {
  const path = slug ? `/news/${encodeURIComponent(slug)}` : "/news";
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (tag) params.set("tag", tag);
  if (page > 1) params.set("page", String(page));
  return params.size ? `${path}?${params}` : path;
}
