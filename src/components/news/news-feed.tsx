"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "@/components/ui/button";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import type { NewsFeedPage } from "@/lib/news";
import { NewsDate, NewsTags } from "./news-article-content";
import { readNewsFeed, saveNewsFeed } from "./news-feed-history";
import { NewsMotionImage } from "./news-motion-image";
import { newsFeedHref, newsHref, type NewsSearch } from "./news-urls";
import styles from "./news.module.css";

function subscribeToObserverSupport() {
  return () => {};
}

function hasIntersectionObserver() {
  return typeof IntersectionObserver === "function";
}

function assumeObserverOnServer() {
  return true;
}

type LoadingStatus = "idle" | "loading" | "failed";

// Match the one-, two-, and three-column news grid and public content width.
const cardImageSizes =
  "(width < 48rem) calc(100vw - 26px), (width < 80rem) calc(50vw - 45px), (width < 1480px) calc(33.33vw - 36px), 457px";

export function NewsFeed({
  language,
  search,
  initial,
}: {
  language: InterfaceLanguage;
  search: NewsSearch;
  initial: NewsFeedPage;
}) {
  const href = newsHref(search);
  const [restored] = useState(() => readNewsFeed(href, language));
  const [feed, setFeed] = useState(() => restored?.feed ?? initial);
  const [status, setStatus] = useState<LoadingStatus>("idle");
  const returnLink = useRef<HTMLAnchorElement>(null);
  const touchArticleId = useRef<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const lastLoadedHref = useRef<string | null>(null);
  const autoLoad = useSyncExternalStore(
    subscribeToObserverSupport,
    hasIntersectionObserver,
    assumeObserverOnServer,
  );
  const moreHref = feed.nextCursor
    ? newsFeedHref(search, feed.nextCursor)
    : null;

  useLayoutEffect(() => {
    if (!restored) return;
    returnLink.current?.focus({ preventScroll: true });
    window.scrollTo({ top: restored.scrollY, behavior: "instant" });
  }, [restored]);

  const loadMore = useCallback(async () => {
    if (!moreHref || request.current || lastLoadedHref.current === moreHref)
      return;

    const controller = new AbortController();
    request.current = controller;
    setStatus("loading");

    try {
      const response = await fetch(moreHref, { signal: controller.signal });
      if (!response.ok) throw new Error("Could not load news");
      const next: NewsFeedPage = await response.json();
      if (!Array.isArray(next.articles)) throw new Error("Invalid news feed");
      if (controller.signal.aborted) return;

      const nextCursor =
        next.nextCursor && newsFeedHref(search, next.nextCursor) !== moreHref
          ? next.nextCursor
          : null;

      lastLoadedHref.current = moreHref;
      setFeed((current) => {
        const articles = new Map(
          current.articles.map((article) => [article.id, article]),
        );
        for (const article of next.articles) {
          if (!articles.has(article.id)) articles.set(article.id, article);
        }
        return { articles: [...articles.values()], nextCursor };
      });
      setStatus("idle");
    } catch {
      if (!controller.signal.aborted) setStatus("failed");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [moreHref, search]);

  useEffect(() => {
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []);

  useEffect(() => {
    const target = sentinel.current;
    if (!hasIntersectionObserver() || !moreHref || !target || status !== "idle")
      return;

    let observing = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (observing && entries.some((entry) => entry.isIntersecting))
          void loadMore();
      },
      { rootMargin: "0px 0px 240px" },
    );
    observer.observe(target);
    return () => {
      observing = false;
      observer.disconnect();
    };
  }, [loadMore, moreHref, status]);

  const th = language === "th";
  const loadedMore = feed.articles.length > initial.articles.length;
  const statusMessage =
    status === "failed"
      ? th
        ? "โหลดข่าวเพิ่มเติมไม่สำเร็จ"
        : "Could not load more news"
      : status === "loading"
        ? th
          ? "กำลังโหลดข่าวเพิ่มเติม…"
          : "Loading more news…"
        : loadedMore
          ? th
            ? `แสดงข่าว ${feed.articles.length} รายการ`
            : `Showing ${feed.articles.length} articles`
          : "";

  return (
    <>
      <div className={styles.cards}>
        {feed.articles.map((article, index) => {
          const first = index === 0;
          const title = th ? article.titleTh : article.titleEn;
          const articleHref = newsHref(search, article.slug);
          return (
            <article key={article.id} className={`product-card ${styles.card}`}>
              <NewsMotionImage
                src={article.imageUrl}
                videoUrl={article.videoUrl}
                alt={th ? article.imageAltTh : article.imageAltEn}
                language={language}
                cardTitle={title}
                className={styles.cardImage}
                eager={first}
                fetchPriority={first ? "high" : undefined}
                sizes={cardImageSizes}
                fallback={
                  <Image
                    src="/news-card-fallback.webp"
                    alt=""
                    width={960}
                    height={540}
                    className={styles.cardImage}
                    sizes={cardImageSizes}
                    loading={first ? "eager" : "lazy"}
                    fetchPriority={first ? "high" : undefined}
                  />
                }
              />
              <div className={styles.cardContent}>
                <NewsDate
                  date={new Date(article.publishedAt)}
                  language={language}
                />
                <h2 className={styles.cardTitle}>
                  <Link
                    href={articleHref}
                    prefetch={false}
                    ref={
                      restored?.focusArticleId === article.id
                        ? returnLink
                        : null
                    }
                    onPointerUp={(event) => {
                      // Safari can report a touch-generated click as a mouse click.
                      touchArticleId.current =
                        event.pointerType === "touch" ? article.id : null;
                    }}
                    onClick={(event) => {
                      if (event.detail === 0) touchArticleId.current = null;
                    }}
                    onNavigate={() => {
                      const openedByTouch =
                        touchArticleId.current === article.id;
                      touchArticleId.current = null;
                      saveNewsFeed(
                        {
                          href,
                          language,
                          feed,
                          scrollY: window.scrollY,
                          focusArticleId: openedByTouch ? null : article.id,
                        },
                        articleHref,
                      );
                    }}
                  >
                    <span className="line-clamp-2">{title}</span>
                  </Link>
                </h2>
                <NewsTags language={language} tags={article.tags} compact />
              </div>
            </article>
          );
        })}
      </div>
      <div ref={sentinel} className={moreHref ? styles.feedFooter : undefined}>
        <p
          role="status"
          className={status === "idle" ? "sr-only" : styles.feedStatus}
        >
          {statusMessage}
        </p>
        {moreHref && (status === "failed" || !autoLoad) && (
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onClick={() => void loadMore()}
            disabled={status === "loading"}
          >
            {status === "failed"
              ? th
                ? "ลองอีกครั้ง"
                : "Try again"
              : th
                ? "โหลดข่าวเพิ่มเติม"
                : "Load more news"}
          </Button>
        )}
      </div>
    </>
  );
}
