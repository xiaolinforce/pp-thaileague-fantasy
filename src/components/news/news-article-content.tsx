import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { badgeVariants } from "@/components/ui/badge";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { isNewsUrl, type NewsArticle, type NewsTag } from "@/lib/news";
import { cn } from "@/lib/utils";
import { NewsMotionImage } from "./news-motion-image";
import { newsHref } from "./news-urls";
import styles from "./news.module.css";

// The article column is at most 52rem wide, including its panel padding.
const articleImageSizes = "(width < 52rem) 100vw, 52rem";

export function NewsDate({
  date,
  language,
}: {
  date: Date;
  language: InterfaceLanguage;
}) {
  return (
    <time className={styles.date} dateTime={date.toISOString()}>
      {new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
        dateStyle: "medium",
        timeZone: "Asia/Bangkok",
      }).format(date)}
    </time>
  );
}

export function NewsTags({
  tags,
  language,
  preview = false,
  compact = false,
}: {
  tags: NewsTag[];
  language: InterfaceLanguage;
  preview?: boolean;
  compact?: boolean;
}) {
  if (tags.length === 0) return null;
  const className = cn(badgeVariants({ variant: "secondary" }), styles.tag);
  const visibleTags = compact ? tags.slice(0, 2) : tags;
  const remaining = tags.length - visibleTags.length;
  const th = language === "th";

  return (
    <ul
      className={styles.tags}
      aria-label={th ? "ทีมที่เกี่ยวข้อง" : "Related teams"}
    >
      {visibleTags.map(({ key, nameTh, nameEn, shortNameTh, shortNameEn }) => {
        const fullName = th ? nameTh : nameEn;
        const shortName = th ? shortNameTh : shortNameEn;
        const name = compact ? shortName?.trim() || fullName : fullName;
        return (
          <li key={key}>
            {compact || preview ? (
              <span
                className={className}
                title={name !== fullName ? fullName : undefined}
              >
                {name}
              </span>
            ) : (
              <Link
                className={className}
                href={newsHref({ tags: [key] })}
                prefetch={false}
              >
                {name}
              </Link>
            )}
          </li>
        );
      })}
      {remaining > 0 && (
        <li>
          <span className={className}>
            <span aria-hidden="true">+{remaining}</span>
            <span className="sr-only">
              {th ? `อีก ${remaining} ทีม` : `${remaining} more teams`}
            </span>
          </span>
        </li>
      )}
    </ul>
  );
}

type ArticleContent = Pick<
  NewsArticle,
  | "titleTh"
  | "titleEn"
  | "bodyTh"
  | "bodyEn"
  | "imageUrl"
  | "imageAltTh"
  | "imageAltEn"
  | "sources"
  | "tags"
  | "publishedAt"
> & { video?: NewsArticle["video"] };

export function NewsArticleContent({
  article,
  language,
  preview = false,
  videoUrl,
}: {
  article: ArticleContent;
  language: InterfaceLanguage;
  preview?: boolean;
  videoUrl?: string | null;
}) {
  const th = language === "th";
  const title = th ? article.titleTh : article.titleEn;
  const body = th ? article.bodyTh : article.bodyEn;
  const imageAlt = th ? article.imageAltTh : article.imageAltEn;
  const sources = article.sources.filter(({ url }) => isNewsUrl(url));
  const Heading = preview ? "p" : "h1";

  return (
    <article className={styles.article} lang={language}>
      <header className={styles.articleHeader}>
        <Heading className={styles.articleTitle}>
          {title || (th ? "ฉบับร่างไม่มีชื่อ" : "Untitled draft")}
        </Heading>
        {article.publishedAt && (
          <NewsDate date={article.publishedAt} language={language} />
        )}
        <NewsTags tags={article.tags} language={language} preview={preview} />
      </header>
      <NewsMotionImage
        src={article.imageUrl}
        videoUrl={
          videoUrl === undefined ? (article.video?.url ?? null) : videoUrl
        }
        alt={imageAlt}
        language={language}
        preview={preview}
        sizes={articleImageSizes}
      />
      {body && (
        <div className={styles.articleBody}>
          {body
            .trim()
            .split(/\r?\n\s*\r?\n/)
            .map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
        </div>
      )}
      {sources.length > 0 && (
        <footer className={styles.sources}>
          <h2>{th ? "แหล่งข่าว" : "Sources"}</h2>
          <ul>
            {sources.map(({ url, nameTh, nameEn }, index) => (
              <li key={`${url}-${index}`}>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {th ? nameTh : nameEn}
                  <ExternalLink size={15} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </footer>
      )}
    </article>
  );
}
