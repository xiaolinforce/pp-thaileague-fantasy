import "server-only";

import { eq } from "drizzle-orm";
import {
  fantasyAdminAuditLog,
  newsArticleClubs,
  newsArticles,
} from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import {
  isManagedNewsCover,
  newsMediaPaths,
} from "@/lib/media/news-image-path";
import {
  hasOtherNewsTeamConflict,
  isNewsId,
  isNewsSlug,
  isNewsTeamCategory,
  isNewsUrl,
  newsLimits,
  thailandNewsTags,
  type NewsInput,
  type NewsVideo,
} from "@/lib/news";
import { lockNewsMedia, newsMediaExists, newsMediaStoreId } from "./news-media";
import { getThaiLeagueClubOptions } from "./thai-football";

export class NewsWriteError extends Error {
  constructor(
    readonly code:
      | "stale"
      | "tags"
      | "invalid"
      | "slug"
      | "otherTeamConflict"
      | "imageRequired"
      | "videoUpload",
  ) {
    super(code);
  }
}

export async function saveNews(
  input: NewsInput,
  actor: string,
  media: { imageUrl?: string; video?: NewsVideo | null },
) {
  const { id, intent, revision } = input;
  if (
    !isNewsId(id) ||
    (revision !== null && (!Number.isSafeInteger(revision) || revision < 1)) ||
    !["save", "publish", "unpublish"].includes(intent)
  ) {
    throw new NewsWriteError("invalid");
  }
  if (intent === "unpublish") return unpublishNews(id, revision, actor);

  const slug = input.slug.trim();
  if (!isNewsSlug(slug)) throw new NewsWriteError("slug");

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

    const imageUrl = media.imageUrl ?? before?.imageUrl ?? null;
    if (!isManagedNewsCover(imageUrl, id, storeId)) {
      throw new NewsWriteError("imageRequired");
    }
    const video = media.video;
    const mediaValues = {
      imageUrl,
      videoUrl:
        video === undefined ? (before?.videoUrl ?? null) : (video?.url ?? null),
      videoSource:
        video === undefined
          ? (before?.videoSource ?? null)
          : (video?.source ?? null),
      videoDurationMs:
        video === undefined
          ? (before?.videoDurationMs ?? null)
          : (video?.durationMs ?? null),
      videoFrameCount:
        video === undefined
          ? (before?.videoFrameCount ?? null)
          : (video?.frameCount ?? null),
      videoSizeBytes:
        video === undefined
          ? (before?.videoSizeBytes ?? null)
          : (video?.sizeBytes ?? null),
      videoSmallUrl:
        video === undefined
          ? (before?.videoSmallUrl ?? null)
          : (video?.small?.url ?? null),
      videoSmallSizeBytes:
        video === undefined
          ? (before?.videoSmallSizeBytes ?? null)
          : (video?.small?.sizeBytes ?? null),
    };

    const clubKeys = tagKeys.filter((tag) => !isNewsTeamCategory(tag));
    const options = clubKeys.length ? await getThaiLeagueClubOptions(tx) : [];
    const clubIds = options
      .filter(({ slug }) => clubKeys.includes(slug))
      .map(({ id }) => id);
    if (clubIds.length !== clubKeys.length) throw new NewsWriteError("tags");

    const now = new Date();
    const publishedAt =
      before?.publishedAt ?? (intent === "publish" ? now : null);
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
      const nextPaths = newsMediaPaths({ ...article, ...mediaValues }, storeId);
      const addedPaths = [...nextPaths].filter(
        (path) => !previousPaths.has(path),
      );
      const exists = await Promise.all(addedPaths.map(newsMediaExists));
      const missingPath = addedPaths[exists.indexOf(false)];
      if (missingPath) {
        throw new NewsWriteError(
          missingPath.startsWith("videos/news/") ? "videoUpload" : "invalid",
        );
      }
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
      ...mediaValues,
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
    return { id, slug, revision: after.revision, storeId, replacedMediaPaths };
  });
}

async function unpublishNews(
  id: string,
  revision: number | null,
  actor: string,
) {
  return transactionDb.transaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(newsArticles)
      .where(eq(newsArticles.id, id))
      .for("update");
    if (!before || before.revision !== revision || !before.publishedAt) {
      throw new NewsWriteError("stale");
    }
    const clubs = await tx
      .select({ clubId: newsArticleClubs.clubId })
      .from(newsArticleClubs)
      .where(eq(newsArticleClubs.articleId, id));
    const clubIds = clubs.map(({ clubId }) => clubId);
    const [after] = await tx
      .update(newsArticles)
      .set({
        publishedAt: null,
        updatedAt: new Date(),
        revision: before.revision + 1,
      })
      .where(eq(newsArticles.id, id))
      .returning();
    await tx.insert(fantasyAdminAuditLog).values({
      action: "unpublish_news_article",
      entityType: "news_article",
      entityId: id,
      changedBy: actor,
      before: { ...before, clubIds },
      after: { ...after, clubIds },
    });
    return {
      id,
      slug: after.slug,
      revision: after.revision,
      storeId: null,
      replacedMediaPaths: [],
    };
  });
}
