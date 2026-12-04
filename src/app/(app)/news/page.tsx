import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cache, Suspense } from "react";
import { AppShell } from "@/components/fantasy/app-shell";
import { NewsDate, NewsTags } from "@/components/news/news-article-content";
import { NewsImage } from "@/components/news/news-image";
import {
  newsHref,
  readNewsSearch,
  type NewsSearch,
  type NewsSearchParams,
} from "@/components/news/news-urls";
import styles from "@/components/news/news.module.css";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { getNewsTeamFilterOptions, listPublishedNews } from "@/data/news";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { getRequestLanguage } from "@/lib/i18n/server";
import type { NewsTag } from "@/lib/news";
import { publicMetadata, SITE_URL } from "@/lib/seo";
import { NewsFilters } from "./filters";

type Props = { searchParams: Promise<NewsSearchParams> };
const readPublishedNews = cache(
  (language: InterfaceLanguage, query: string, tag: string, page: number) =>
    listPublishedNews({ language, query, tag, page }),
);

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const [language, params] = await Promise.all([
    getRequestLanguage(),
    searchParams,
  ]);
  const metadata = publicMetadata("/news", language);
  const { query, tag, page } = readNewsSearch(params);
  if (query || tag)
    return { ...metadata, robots: { index: false, follow: true } };
  if (page === 1) return metadata;

  const { page: resolvedPage } = await readPublishedNews(
    language,
    "",
    "",
    page,
  );
  const canonical = new URL(newsHref({ page: resolvedPage }), SITE_URL).href;
  return {
    ...metadata,
    alternates: { canonical },
    robots:
      resolvedPage === page ? metadata.robots : { index: false, follow: true },
    openGraph: { ...metadata.openGraph, url: canonical },
  };
}

export default async function NewsPage({ searchParams }: Props) {
  const [language, params, tags] = await Promise.all([
    getRequestLanguage(),
    searchParams,
    getNewsTeamFilterOptions(),
  ]);
  const requestedSearch = readNewsSearch(params);
  const activeTag = tags.find(({ key }) => key === requestedSearch.tag);
  const search = { ...requestedSearch, tag: activeTag?.key ?? "" };
  const th = language === "th";

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content">
        <header className="reading-page-header">
          <h1>{th ? "ข่าวสาร" : "News"}</h1>
        </header>
        <NewsFilters language={language} search={search} tags={tags} />
        <Suspense
          fallback={
            <div role="status" aria-busy="true">
              <span className="sr-only">
                {th ? "กำลังโหลดข่าวสาร" : "Loading news"}
              </span>
              <div className={styles.cards} aria-hidden="true">
                {[1, 2, 3].map((key) => (
                  <Skeleton key={key} className="h-52 rounded-2xl" />
                ))}
              </div>
            </div>
          }
        >
          <NewsResults
            language={language}
            search={search}
            activeTag={activeTag}
          />
        </Suspense>
      </main>
    </AppShell>
  );
}

async function NewsResults({
  language,
  search,
  activeTag,
}: {
  language: InterfaceLanguage;
  search: NewsSearch;
  activeTag?: NewsTag;
}) {
  const { articles, page, totalPages } = await readPublishedNews(
    language,
    search.query,
    search.tag,
    search.page,
  );
  const currentSearch = { ...search, page };
  const th = language === "th";
  const firstPageLink = Math.max(1, Math.min(page - 1, totalPages - 2));
  const numberedPages = Array.from(
    { length: Math.min(3, totalPages) },
    (_, index) => firstPageLink + index,
  );

  return (
    <>
      {articles.length > 0 ? (
        <div className={styles.cards}>
          {articles.map((article) => (
            <article key={article.id} className={`product-card ${styles.card}`}>
              <NewsImage
                src={article.imageUrl}
                alt={th ? article.imageAltTh : article.imageAltEn}
                className={styles.cardImage}
                fallback={
                  <Image
                    src="/news-card-fallback.webp"
                    alt=""
                    width={960}
                    height={540}
                    className={styles.cardImage}
                    unoptimized
                  />
                }
              />
              <div className={styles.cardContent}>
                {article.publishedAt && (
                  <NewsDate date={article.publishedAt} language={language} />
                )}
                <h2 className={styles.cardTitle}>
                  <Link
                    href={newsHref(currentSearch, article.slug)}
                    prefetch={false}
                  >
                    {th ? article.titleTh : article.titleEn}
                  </Link>
                </h2>
                <NewsTags language={language} tags={article.tags} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="product-card inline-empty-state large">
          <h2>
            {currentSearch.query || currentSearch.tag
              ? th
                ? "ไม่พบข่าวที่ตรงกับการค้นหา"
                : "No matching news"
              : th
                ? "ยังไม่มีข่าวเผยแพร่"
                : "No news published yet"}
          </h2>
          {(currentSearch.query || activeTag) && (
            <p>
              {[
                currentSearch.query && `“${currentSearch.query}”`,
                activeTag && (th ? activeTag.nameTh : activeTag.nameEn),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </section>
      )}

      {totalPages > 1 && (
        <Pagination
          aria-label={th ? "หน้ารายการข่าว" : "News pages"}
          className={styles.pagination}
        >
          <PaginationContent>
            {page > 1 && (
              <PaginationItem>
                <PaginationPrevious
                  href={newsHref({ ...currentSearch, page: page - 1 })}
                  aria-label={th ? "หน้าก่อนหน้า" : "Previous page"}
                  text={th ? "ก่อนหน้า" : "Previous"}
                />
              </PaginationItem>
            )}
            {numberedPages.map((number) => (
              <PaginationItem key={number}>
                <PaginationLink
                  href={newsHref({ ...currentSearch, page: number })}
                  isActive={number === page}
                  aria-label={`${th ? "หน้า" : "Page"} ${number}/${totalPages}`}
                >
                  {number}
                </PaginationLink>
              </PaginationItem>
            ))}
            {page < totalPages && (
              <PaginationItem>
                <PaginationNext
                  href={newsHref({ ...currentSearch, page: page + 1 })}
                  aria-label={th ? "หน้าถัดไป" : "Next page"}
                  text={th ? "ถัดไป" : "Next"}
                />
              </PaginationItem>
            )}
          </PaginationContent>
        </Pagination>
      )}
    </>
  );
}
