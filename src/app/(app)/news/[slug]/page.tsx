import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/fantasy/app-shell";
import { NewsArticleContent } from "@/components/news/news-article-content";
import { NewsBackLink } from "@/components/news/news-back-link";
import {
  newsHref,
  readNewsSearch,
  type NewsSearchParams,
} from "@/components/news/news-urls";
import styles from "@/components/news/news.module.css";
import { buttonVariants } from "@/components/ui/button";
import { getPublishedNews } from "@/data/news";
import { getRequestLanguage } from "@/lib/i18n/server";
import { isPreview, SITE_NAME, SITE_URL } from "@/lib/seo";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<NewsSearchParams>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, language] = await Promise.all([
    params,
    getRequestLanguage(),
  ]);
  const article = await getPublishedNews(slug);
  if (!article) notFound();

  const th = language === "th";
  const heading = th ? article.titleTh : article.titleEn;
  const title = `${heading} | ${SITE_NAME}`;
  const body = (th ? article.bodyTh : article.bodyEn)
    .replace(/\s+/g, " ")
    .trim();
  const description =
    body.length > 155 ? `${body.slice(0, 154).trimEnd()}…` : body;
  const canonical = new URL(newsHref({}, article.slug), SITE_URL).href;
  const images = article.imageUrl
    ? [
        {
          url: article.imageUrl,
          alt: th ? article.imageAltTh : article.imageAltEn,
        },
      ]
    : [];

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: !isPreview, follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      type: "article",
      locale: th ? "th_TH" : "en_GB",
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: article.updatedAt.toISOString(),
      images,
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      title,
      description,
      images,
    },
  };
}

export default async function NewsArticlePage({ params, searchParams }: Props) {
  const [{ slug }, language, search] = await Promise.all([
    params,
    getRequestLanguage(),
    searchParams,
  ]);
  const article = await getPublishedNews(slug);
  if (!article) notFound();

  const backHref = newsHref(readNewsSearch(search));
  const th = language === "th";

  return (
    <AppShell localizeContent={false}>
      <main
        id="main-content"
        className={`content product-content ${styles.articlePage}`}
      >
        <NewsBackLink
          href={backHref}
          className={buttonVariants({
            variant: "ghost",
            className: styles.back,
          })}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {backHref === "/news"
            ? th
              ? "ข่าวทั้งหมด"
              : "All news"
            : th
              ? "กลับไปยังผลการค้นหา"
              : "Back to results"}
        </NewsBackLink>
        <div className={`product-card ${styles.articlePanel}`}>
          <NewsArticleContent article={article} language={language} />
        </div>
      </main>
    </AppShell>
  );
}
