import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { AppShell } from "@/components/fantasy/app-shell";
import { NewsFeed } from "@/components/news/news-feed";
import { NewsMotionGroup } from "@/components/news/news-motion-group";
import {
  newsHref,
  readNewsSearch,
  type NewsSearch,
  type NewsSearchParams,
} from "@/components/news/news-urls";
import styles from "@/components/news/news.module.css";
import { Skeleton } from "@/components/ui/skeleton";
import { getNewsTeamFilterOptions, listPublishedNews } from "@/data/news";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { getRequestLanguage } from "@/lib/i18n/server";
import type { NewsTag } from "@/lib/news";
import { publicMetadata, SITE_URL } from "@/lib/seo";
import { NewsFilters } from "./filters";

type Props = { searchParams: Promise<NewsSearchParams> };
const allTeamTags: string[] = [];
const readPublishedNews = cache(
  (language: InterfaceLanguage, query: string, tags: string[], page: number) =>
    listPublishedNews({ language, query, tags, page }),
);

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const [language, params] = await Promise.all([
    getRequestLanguage(),
    searchParams,
  ]);
  const metadata = publicMetadata("/news", language);
  const { query, tags, page } = readNewsSearch(params);
  if (query || tags.length)
    return { ...metadata, robots: { index: false, follow: true } };
  if (page === 1) return metadata;

  const { page: resolvedPage } = await readPublishedNews(
    language,
    "",
    allTeamTags,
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
  const activeTags = tags.filter(({ key }) =>
    requestedSearch.tags.includes(key),
  );
  const search = {
    ...requestedSearch,
    tags: activeTags.length ? activeTags.map(({ key }) => key) : allTeamTags,
  };
  const th = language === "th";

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content">
        <NewsMotionGroup>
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
              activeTags={activeTags}
            />
          </Suspense>
        </NewsMotionGroup>
      </main>
    </AppShell>
  );
}

async function NewsResults({
  language,
  search,
  activeTags,
}: {
  language: InterfaceLanguage;
  search: NewsSearch;
  activeTags: NewsTag[];
}) {
  const { page, ...initial } = await readPublishedNews(
    language,
    search.query,
    search.tags,
    search.page,
  );
  const currentSearch = { ...search, page };
  if (initial.articles.length) {
    return (
      <NewsFeed
        key={`${language}:${newsHref(currentSearch)}`}
        language={language}
        search={currentSearch}
        initial={initial}
      />
    );
  }

  const th = language === "th";
  const activeLabels = [
    search.query ? `“${search.query}”` : "",
    ...activeTags.map((tag) => (th ? tag.nameTh : tag.nameEn)),
  ].filter(Boolean);
  return (
    <section className="product-card inline-empty-state large">
      <h2>
        {activeLabels.length
          ? th
            ? "ไม่พบข่าวที่ตรงกับการค้นหา"
            : "No matching news"
          : th
            ? "ยังไม่มีข่าวเผยแพร่"
            : "No news published yet"}
      </h2>
      {activeLabels.length > 0 && <p>{activeLabels.join(" · ")}</p>}
    </section>
  );
}
