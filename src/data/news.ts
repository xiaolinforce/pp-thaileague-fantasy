import "server-only";

import {
  and,
  arrayOverlaps,
  asc,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { db } from "@/db";
import { clubs, newsArticleClubs, newsArticles } from "@/db/schema";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { pairedNewsSmallVideoUrl } from "@/lib/media/news-image-path";
import {
  isNewsId,
  isNewsSlug,
  isNewsTeamCategory,
  newsTeamCategories,
  thailandNewsTags,
  type NewsArticle,
  type NewsFeedCursor,
  type NewsFeedPage,
  type NewsTag,
} from "@/lib/news";
import { getFootballClubIdentities } from "./football-team-identities";
import { getThaiLeagueClubOptions } from "./thai-football";

const newsBatchSize = 12;
/** Invalidated by the news editor; club renames reach readers within 5 min. */
export const PUBLIC_NEWS_CACHE_TAG = "public-news";
const publicNewsCache = { revalidate: 300, tags: [PUBLIC_NEWS_CACHE_TAG] };
const publicNewsOrder = [desc(newsArticles.publishedAt), desc(newsArticles.id)];
const articleColumns = {
  id: newsArticles.id,
  slug: newsArticles.slug,
  titleTh: newsArticles.titleTh,
  titleEn: newsArticles.titleEn,
  bodyTh: newsArticles.bodyTh,
  bodyEn: newsArticles.bodyEn,
  imageUrl: newsArticles.imageUrl,
  imageAltTh: newsArticles.imageAltTh,
  imageAltEn: newsArticles.imageAltEn,
  videoUrl: newsArticles.videoUrl,
  videoSource: newsArticles.videoSource,
  videoDurationMs: newsArticles.videoDurationMs,
  videoFrameCount: newsArticles.videoFrameCount,
  videoSizeBytes: newsArticles.videoSizeBytes,
  videoSmallUrl: newsArticles.videoSmallUrl,
  videoSmallSizeBytes: newsArticles.videoSmallSizeBytes,
  teamCategories: newsArticles.teamCategories,
  sources: newsArticles.sources,
  publishedAt: newsArticles.publishedAt,
  updatedAt: newsArticles.updatedAt,
  revision: newsArticles.revision,
};

export async function getNewsTagOptions(): Promise<NewsTag[]> {
  const options = await getThaiLeagueClubOptions();
  return [
    ...newsTeamCategories,
    ...options.map(({ slug, nameTh, nameEn }) => ({
      key: slug,
      nameTh,
      nameEn,
    })),
  ];
}

export const getNewsTeamFilterOptions = unstable_cache(
  readNewsTeamFilterOptions,
  ["public-news-team-filters"],
  { revalidate: 300, tags: [PUBLIC_NEWS_CACHE_TAG, "fixtures-dataset"] },
);

async function readNewsTeamFilterOptions() {
  const [tags, { byId }] = await Promise.all([
    getNewsTagOptions(),
    getFootballClubIdentities(),
  ]);
  const colorsBySlug = new Map(
    Array.from(byId.values(), ({ slug, colors }) => [slug, colors] as const),
  );

  return tags.map((tag) => {
    const colors = colorsBySlug.get(tag.key);
    return {
      ...tag,
      color: colors?.[0] ?? null,
      secondaryColor: colors?.[1] ?? null,
      flagCode: thailandNewsTags.some(({ key }) => key === tag.key)
        ? "th"
        : null,
    };
  });
}

async function addTags<Row extends { id: string; teamCategories: string[] }>(
  rows: Row[],
) {
  if (!rows.length) return [];
  const taggedClubs = await db
    .select({
      articleId: newsArticleClubs.articleId,
      key: clubs.slug,
      nameTh: clubs.nameTh,
      nameEn: clubs.nameEn,
      shortNameTh: clubs.shortNameTh,
      shortNameEn: clubs.shortNameEn,
    })
    .from(newsArticleClubs)
    .innerJoin(clubs, eq(newsArticleClubs.clubId, clubs.id))
    .where(
      inArray(
        newsArticleClubs.articleId,
        rows.map(({ id }) => id),
      ),
    )
    .orderBy(asc(clubs.nameTh), asc(clubs.id));
  const tagsByArticle = new Map<string, NewsTag[]>();
  for (const { articleId, ...tag } of taggedClubs) {
    const tags = tagsByArticle.get(articleId) ?? [];
    tags.push(tag);
    tagsByArticle.set(articleId, tags);
  }
  return rows.map(({ teamCategories, ...row }) => ({
    ...row,
    tags: [
      ...newsTeamCategories.filter(({ key }) => teamCategories.includes(key)),
      ...(tagsByArticle.get(row.id) ?? []),
    ],
  }));
}

export async function listAdminNews({ page: requestedPage }: { page: number }) {
  const pageSize = 20;
  const total = await db.$count(newsArticles);
  const totalPages = Math.ceil(total / pageSize);
  const page = Math.min(
    Math.max(Number.isSafeInteger(requestedPage) ? requestedPage : 1, 1),
    Math.max(totalPages, 1),
  );
  const rows = total
    ? await db
        .select(articleColumns)
        .from(newsArticles)
        .orderBy(desc(newsArticles.updatedAt), desc(newsArticles.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    : [];
  return { articles: await addTags(rows), page, totalPages };
}

type PublishedNewsFilters = {
  language: InterfaceLanguage;
  query: string;
  tags: string[];
};

function publishedNewsWhere({ language, query, tags }: PublishedNewsFilters) {
  const [title, body] =
    language === "th"
      ? [newsArticles.titleTh, newsArticles.bodyTh]
      : [newsArticles.titleEn, newsArticles.bodyEn];
  const matchText = query
    ? or(
        sql`strpos(lower(${title}), lower(${query})) > 0`,
        sql`strpos(lower(${body}), lower(${query})) > 0`,
      )
    : undefined;
  const categoryTags = tags.filter(isNewsTeamCategory);
  const clubTags = tags.filter((tag) => !isNewsTeamCategory(tag));
  const matchTeam = or(
    categoryTags.length
      ? arrayOverlaps(newsArticles.teamCategories, categoryTags)
      : undefined,
    clubTags.length
      ? exists(
          db
            .select({ id: newsArticleClubs.articleId })
            .from(newsArticleClubs)
            .innerJoin(clubs, eq(newsArticleClubs.clubId, clubs.id))
            .where(
              and(
                eq(newsArticleClubs.articleId, newsArticles.id),
                inArray(clubs.slug, clubTags),
              ),
            ),
        )
      : undefined,
  );
  return and(isNotNull(newsArticles.publishedAt), matchText, matchTeam);
}

async function readNewsFeed(
  where: SQL | undefined,
  offset = 0,
): Promise<NewsFeedPage> {
  const rows = await db
    .select({
      id: newsArticles.id,
      slug: newsArticles.slug,
      titleTh: newsArticles.titleTh,
      titleEn: newsArticles.titleEn,
      imageUrl: newsArticles.imageUrl,
      imageAltTh: newsArticles.imageAltTh,
      imageAltEn: newsArticles.imageAltEn,
      videoUrl: newsArticles.videoUrl,
      videoSmallUrl: newsArticles.videoSmallUrl,
      teamCategories: newsArticles.teamCategories,
      // Keep database precision so articles sharing a JavaScript millisecond
      // can still be paged in the correct order.
      publishedAt: sql<string>`to_char(${newsArticles.publishedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(newsArticles)
    .where(where)
    .orderBy(...publicNewsOrder)
    .limit(newsBatchSize + 1)
    .offset(offset);

  const articles = await addTags(rows.slice(0, newsBatchSize));
  const last = articles.at(-1);
  return {
    articles: articles.map(({ publishedAt, videoSmallUrl, ...article }) => ({
      ...article,
      // Cards load one file, so choose it before the browser sees a URL.
      videoUrl:
        pairedNewsSmallVideoUrl(article.videoUrl, videoSmallUrl) ??
        article.videoUrl,
      publishedAt: `${publishedAt.slice(0, 23)}Z`,
    })),
    nextCursor:
      rows.length > newsBatchSize && last
        ? { id: last.id, publishedAt: last.publishedAt }
        : null,
  };
}

async function readPublishedNews({
  page: requestedPage,
  ...filters
}: PublishedNewsFilters & { page: number }) {
  const where = publishedNewsWhere(filters);
  const total = requestedPage > 1 ? await db.$count(newsArticles, where) : 0;
  const page = Math.min(
    requestedPage,
    Math.max(1, Math.ceil(total / newsBatchSize)),
  );
  const feed = await readNewsFeed(where, (page - 1) * newsBatchSize);
  return { ...feed, page };
}

// Cache only the unfiltered first page (News and Home) so request parameters
// cannot create unbounded cache entries.
const readCachedLatestNews = unstable_cache(
  (language: InterfaceLanguage) =>
    readPublishedNews({ language, query: "", tags: [], page: 1 }),
  ["public-news-latest"],
  publicNewsCache,
);

export function listPublishedNews(
  filters: PublishedNewsFilters & { page: number },
) {
  return !filters.query && !filters.tags.length && filters.page === 1
    ? readCachedLatestNews(filters.language)
    : readPublishedNews(filters);
}

export function listMorePublishedNews(
  filters: PublishedNewsFilters,
  cursor: NewsFeedCursor,
) {
  return readNewsFeed(
    and(
      publishedNewsWhere(filters),
      sql`(${newsArticles.publishedAt}, ${newsArticles.id}) < (${cursor.publishedAt}::timestamptz, ${cursor.id}::uuid)`,
    ),
  );
}

async function findNews(where: SQL): Promise<NewsArticle | null> {
  const rows = await db
    .select(articleColumns)
    .from(newsArticles)
    .where(where)
    .limit(1);
  const [row] = await addTags(rows);
  if (!row) return null;
  const {
    videoUrl,
    videoSource,
    videoDurationMs,
    videoFrameCount,
    videoSizeBytes,
    videoSmallUrl,
    videoSmallSizeBytes,
    ...article
  } = row;
  const smallUrl = pairedNewsSmallVideoUrl(videoUrl, videoSmallUrl);
  return {
    ...article,
    video:
      videoUrl && videoSource && videoDurationMs && videoSizeBytes
        ? {
            url: videoUrl,
            source: videoSource,
            durationMs: videoDurationMs,
            frameCount: videoFrameCount,
            sizeBytes: videoSizeBytes,
            small:
              smallUrl && videoSmallSizeBytes
                ? { url: smallUrl, sizeBytes: videoSmallSizeBytes }
                : null,
          }
        : null,
  };
}

const readCachedPublishedArticle = unstable_cache(
  (slug: string) =>
    findNews(
      and(eq(newsArticles.slug, slug), isNotNull(newsArticles.publishedAt))!,
    ),
  ["public-news-article"],
  publicNewsCache,
);

export const getPublishedNews = cache(
  async (slug: string): Promise<NewsArticle | null> => {
    if (!isNewsSlug(slug)) return null;
    const article = await readCachedPublishedArticle(slug);
    // The data cache stores JSON, so restore the article's dates.
    return article
      ? {
          ...article,
          publishedAt: article.publishedAt && new Date(article.publishedAt),
          updatedAt: new Date(article.updatedAt),
        }
      : null;
  },
);

export async function getAdminNews(id: string) {
  return isNewsId(id) ? findNews(eq(newsArticles.id, id)) : null;
}

export function getPublishedNewsPaths() {
  return db
    .select({ slug: newsArticles.slug, updatedAt: newsArticles.updatedAt })
    .from(newsArticles)
    .where(isNotNull(newsArticles.publishedAt))
    .orderBy(desc(newsArticles.publishedAt), desc(newsArticles.id));
}
