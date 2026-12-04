export type NewsSource = { nameTh: string; nameEn: string; url: string };
export type NewsTag = {
  key: string;
  nameTh: string;
  nameEn: string;
  shortNameTh?: string | null;
  shortNameEn?: string | null;
};

export const thailandNewsTag: NewsTag = {
  key: "thailand",
  nameTh: "ทีมชาติไทย",
  nameEn: "Thailand national team",
  shortNameTh: "ไทย",
  shortNameEn: "Thailand",
};

type NewsContent = {
  titleTh: string;
  titleEn: string;
  bodyTh: string;
  bodyEn: string;
  imageUrl: string | null;
  imageAltTh: string;
  imageAltEn: string;
  imageCredit: string;
  sources: NewsSource[];
};

export type NewsArticle = NewsContent & {
  id: string;
  slug: string;
  tags: NewsTag[];
  publishedAt: Date | null;
  updatedAt: Date;
  revision: number;
};

export type NewsFeedCursor = { id: string; publishedAt: string };

export type NewsFeedCard = Pick<
  NewsArticle,
  | "id"
  | "slug"
  | "titleTh"
  | "titleEn"
  | "imageUrl"
  | "imageAltTh"
  | "imageAltEn"
  | "tags"
> & { publishedAt: string };

export type NewsFeedPage = {
  articles: NewsFeedCard[];
  nextCursor: NewsFeedCursor | null;
};

export type NewsInput = NewsContent & {
  id: string;
  revision: number | null;
  slug: string;
  tagKeys: string[];
  intent: "save" | "publish" | "unpublish";
};

export const newsLimits = {
  slug: 120,
  label: 240,
  body: 24000,
  url: 2048,
  sources: 10,
} as const;

export function isNewsSlug(slug: string) {
  return (
    slug.length <= newsLimits.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  );
}

export function isNewsId(id: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
}

export function isNewsUrl(value: string, httpsOnly = false) {
  if (value.length > newsLimits.url || !/^https?:\/\//i.test(value))
    return false;
  try {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      (url.protocol === "https:" || (!httpsOnly && url.protocol === "http:"))
    );
  } catch {
    return false;
  }
}
