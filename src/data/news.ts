import "server-only";

import {
  and,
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
import { cache } from "react";
import { db } from "@/db";
import { clubs, newsArticleClubs, newsArticles } from "@/db/schema";
import {
  isNewsId,
  isNewsSlug,
  thailandNewsTag,
  type NewsArticle,
  type NewsTag,
} from "@/lib/news";
import { getFootballClubIdentities } from "./football-team-identities";
import { getThaiLeagueClubOptions } from "./thai-football";

type ArticleRow = typeof newsArticles.$inferSelect;

export async function getNewsTagOptions(): Promise<NewsTag[]> {
  const options = await getThaiLeagueClubOptions();
  return [
    thailandNewsTag,
    ...options.map(({ slug, nameTh, nameEn }) => ({
      key: slug,
      nameTh,
      nameEn,
    })),
  ];
}

export async function getNewsTeamFilterOptions() {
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
      flagCode: tag.key === thailandNewsTag.key ? "th" : null,
    };
  });
}

async function addTags(rows: ArticleRow[]): Promise<NewsArticle[]> {
  if (!rows.length) return [];
  const taggedClubs = await db
    .select({
      articleId: newsArticleClubs.articleId,
      key: clubs.slug,
      nameTh: clubs.nameTh,
      nameEn: clubs.nameEn,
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
  return rows.map((row) => ({
    ...row,
    tags: [
      ...(row.includesThailand ? [thailandNewsTag] : []),
      ...(tagsByArticle.get(row.id) ?? []),
    ],
  }));
}

async function listNews(
  requestedPage: number,
  pageSize: number,
  order: SQL[],
  where?: SQL,
) {
  const total = await db.$count(newsArticles, where);
  const totalPages = Math.ceil(total / pageSize);
  const page = Math.min(
    Math.max(Number.isSafeInteger(requestedPage) ? requestedPage : 1, 1),
    Math.max(totalPages, 1),
  );
  const rows = total
    ? await db
        .select()
        .from(newsArticles)
        .where(where)
        .orderBy(...order)
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    : [];
  return { articles: await addTags(rows), page, totalPages };
}

export function listPublishedNews({
  language,
  query,
  tag,
  page,
}: {
  language: "th" | "en";
  query: string;
  tag: string;
  page: number;
}) {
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
  const matchTag =
    tag === thailandNewsTag.key
      ? eq(newsArticles.includesThailand, true)
      : tag
        ? exists(
            db
              .select({ id: newsArticleClubs.articleId })
              .from(newsArticleClubs)
              .innerJoin(clubs, eq(newsArticleClubs.clubId, clubs.id))
              .where(
                and(
                  eq(newsArticleClubs.articleId, newsArticles.id),
                  eq(clubs.slug, tag),
                ),
              ),
          )
        : undefined;
  return listNews(
    page,
    12,
    [desc(newsArticles.publishedAt), desc(newsArticles.id)],
    and(isNotNull(newsArticles.publishedAt), matchText, matchTag),
  );
}

export function listAdminNews({ page }: { page: number }) {
  return listNews(page, 20, [
    desc(newsArticles.updatedAt),
    desc(newsArticles.id),
  ]);
}

async function findNews(where: SQL) {
  const rows = await db.select().from(newsArticles).where(where).limit(1);
  return (await addTags(rows))[0] ?? null;
}

export const getPublishedNews = cache(async (slug: string) =>
  isNewsSlug(slug)
    ? findNews(
        and(eq(newsArticles.slug, slug), isNotNull(newsArticles.publishedAt))!,
      )
    : null,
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
