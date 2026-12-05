import "server-only";

import { eq } from "drizzle-orm";
import {
  fantasyAdminAuditLog,
  newsArticleClubs,
  newsArticles,
} from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import { newsMediaPaths } from "@/lib/media/news-image-path";
import {
  hasOtherNewsTeamConflict,
  isNewsId,
  isNewsSlug,
  isNewsTeamCategory,
  isNewsUrl,
  newsLimits,
  thailandNewsTags,
  type NewsInput,
} from "@/lib/news";
import { lockNewsMedia, newsMediaExists, newsMediaStoreId } from "./news-media";
import { getThaiLeagueClubOptions } from "./thai-football";

export class NewsWriteError extends Error {
  constructor(
    readonly code: "stale" | "tags" | "invalid" | "slug" | "otherTeamConflict",
  ) {
    super(code);
  }
}

export async function saveNews(input: NewsInput, actor: string) {
  const { id, intent, revision } = input;
  const slug = input.slug.trim();
  if (!isNewsSlug(slug)) throw new NewsWriteError("slug");
  if (
    !isNewsId(id) ||
    (revision !== null && (!Number.isSafeInteger(revision) || revision < 1)) ||
    !["save", "publish", "unpublish"].includes(intent)
  ) {
    throw new NewsWriteError("invalid");
  }

  const label = (value: string) => {
    const text = value.trim();
    if (text.length > newsLimits.label) throw new NewsWriteError("invalid");
    return text;
  };
  const tagKeys = [...new Set(input.tagKeys)];
  if (hasOtherNewsTeamConflict(tagKeys)) {
    throw new NewsWriteError("otherTeamConflict");
  }
  const teamCategories = tagKeys.filter(isNewsTeamCategory);
  const sources = input.sources
    .map(({ nameTh, nameEn, url }) => ({
      nameTh: label(nameTh),
      nameEn: label(nameEn),
      url: url.trim(),
    }))
    .filter(({ nameTh, nameEn, url }) => nameTh || nameEn || url);
  const article = {
    slug,
    titleTh: label(input.titleTh),
    titleEn: label(input.titleEn),
    bodyTh: input.bodyTh.trim(),
    bodyEn: input.bodyEn.trim(),
    imageUrl: input.imageUrl?.trim() || null,
    imageAltTh: label(input.imageAltTh),
    imageAltEn: label(input.imageAltEn),
    teamCategories,
    // Preserve the old reader's national-team flag if the app is rolled back.
    includesThailand: thailandNewsTags.some(({ key }) =>
      teamCategories.includes(key),
    ),
    sources,
  };

  if (
    article.bodyTh.length > newsLimits.body ||
    article.bodyEn.length > newsLimits.body ||
    (article.imageUrl && !isNewsUrl(article.imageUrl, true)) ||
    sources.length > newsLimits.sources ||
    sources.some(({ url }) => url && !isNewsUrl(url))
  ) {
    throw new NewsWriteError("invalid");
  }

  const storeId = newsMediaStoreId();
  return transactionDb.transaction(async (tx) => {
    if (storeId) await lockNewsMedia(tx);
    const [before] = await tx
      .select()
      .from(newsArticles)
      .where(eq(newsArticles.id, id))
      .for("update");
    if (before ? before.revision !== revision : revision !== null) {
      throw new NewsWriteError("stale");
    }
    if (before && before.slug !== slug) throw new NewsWriteError("slug");

    const clubKeys = tagKeys.filter((tag) => !isNewsTeamCategory(tag));
    const options = clubKeys.length ? await getThaiLeagueClubOptions(tx) : [];
    const clubIds = options
      .filter(({ slug }) => clubKeys.includes(slug))
      .map(({ id }) => id);
    if (clubIds.length !== clubKeys.length) throw new NewsWriteError("tags");

    const now = new Date();
    const publishedAt =
      intent === "unpublish"
        ? null
        : (before?.publishedAt ?? (intent === "publish" ? now : null));
    if (publishedAt) {
      if (
        !tagKeys.length ||
        !article.titleTh ||
        !article.titleEn ||
        !article.bodyTh ||
        !article.bodyEn ||
        !sources.length ||
        sources.some(({ nameTh, nameEn, url }) => !nameTh || !nameEn || !url)
      )
        throw new NewsWriteError("invalid");
    }

    let replacedMediaPaths: string[] = [];
    if (storeId) {
      const previousPaths = before
        ? newsMediaPaths(before, storeId)
        : new Set<string>();
      const nextPaths = newsMediaPaths(article, storeId);
      const addedPaths = [...nextPaths].filter(
        (path) => !previousPaths.has(path),
      );
      const exists = await Promise.all(addedPaths.map(newsMediaExists));
      if (exists.includes(false)) throw new NewsWriteError("invalid");
      replacedMediaPaths = [...previousPaths].filter(
        (path) => !nextPaths.has(path),
      );
    }

    const previousClubs = before
      ? await tx
          .select({ clubId: newsArticleClubs.clubId })
          .from(newsArticleClubs)
          .where(eq(newsArticleClubs.articleId, id))
      : [];
    const values = {
      ...article,
      publishedAt,
      updatedAt: now,
      revision: (before?.revision ?? 0) + 1,
    };
    const [after] = before
      ? await tx
          .update(newsArticles)
          .set(values)
          .where(eq(newsArticles.id, id))
          .returning()
      : await tx
          .insert(newsArticles)
          .values({ id, ...values, imageCredit: "" })
          .onConflictDoNothing()
          .returning();
    if (!after) {
      const [concurrent] = await tx
        .select({ id: newsArticles.id })
        .from(newsArticles)
        .where(eq(newsArticles.id, id))
        .limit(1);
      throw new NewsWriteError(concurrent ? "stale" : "slug");
    }

    if (before)
      await tx
        .delete(newsArticleClubs)
        .where(eq(newsArticleClubs.articleId, id));
    if (clubIds.length) {
      await tx
        .insert(newsArticleClubs)
        .values(clubIds.map((clubId) => ({ articleId: id, clubId })));
    }

    let action = before ? "update_news_article" : "create_news_article";
    if (publishedAt && !before?.publishedAt) action = "publish_news_article";
    if (!publishedAt && before?.publishedAt) action = "unpublish_news_article";
    await tx.insert(fantasyAdminAuditLog).values({
      action,
      entityType: "news_article",
      entityId: id,
      changedBy: actor,
      before: before
        ? { ...before, clubIds: previousClubs.map(({ clubId }) => clubId) }
        : null,
      after: { ...after, clubIds },
    });
    return { id, storeId, replacedMediaPaths };
  });
}
