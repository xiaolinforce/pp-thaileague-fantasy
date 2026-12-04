import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";
import { listAdminNews } from "@/data/news";
import { requireAdmin } from "@/lib/auth/context";
import { getRequestLanguage } from "@/lib/i18n/server";
import { AdminHeading, LinkPendingHint } from "../components";
import admin from "../admin.module.css";
import { adminNewsPath, newsEditorCopy } from "./copy";
import styles from "./news-admin.module.css";

export default async function AdminNews({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  await requireAdmin();
  const { page: requestedPage } = await searchParams;
  const [language, { articles, page, totalPages }] = await Promise.all([
    getRequestLanguage(),
    listAdminNews({
      page: typeof requestedPage === "string" ? Number(requestedPage) : 1,
    }),
  ]);
  const copy = newsEditorCopy[language];
  const date = new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    dateStyle: "medium",
    timeZone: "Asia/Bangkok",
  });
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((a, b) => a - b);

  return (
    <>
      <AdminHeading
        title={copy.manage}
        description={copy.manageDescription}
        titleIsData
      >
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/news" prefetch={false} />}
        >
          {copy.publicNews}
        </Button>
        <Button
          nativeButton={false}
          render={<Link href={`${adminNewsPath}/new`} prefetch={false} />}
        >
          <Plus aria-hidden="true" />
          {copy.create}
        </Button>
      </AdminHeading>
      <section className={admin.panel} aria-label={copy.manage}>
        {articles.length ? (
          <ul className={styles.list}>
            {articles.map((article) => (
              <li className={styles.row} key={article.id}>
                <div className={styles.rowHeadline}>
                  <Link
                    className={admin.link}
                    href={`${adminNewsPath}/${article.id}`}
                    prefetch={false}
                  >
                    {(language === "th" ? article.titleTh : article.titleEn) ||
                      article.titleTh ||
                      article.titleEn ||
                      copy.noTitle}
                    <LinkPendingHint />
                  </Link>
                  <div className={styles.note}>
                    {copy.updated}{" "}
                    <time dateTime={article.updatedAt.toISOString()}>
                      {date.format(article.updatedAt)}
                    </time>
                  </div>
                </div>
                <Badge variant={article.publishedAt ? "default" : "outline"}>
                  {article.publishedAt ? copy.published : copy.draft}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.note}>{copy.noArticles}</p>
        )}
        {totalPages > 1 ? (
          <Pagination
            className={styles.pagination}
            aria-label={copy.pagination}
          >
            <PaginationContent>
              {page > 1 ? (
                <PaginationItem>
                  <PaginationLink size="default" href={`?page=${page - 1}`}>
                    {copy.previous}
                  </PaginationLink>
                </PaginationItem>
              ) : null}
              {pages.map((number) => (
                <PaginationItem key={number}>
                  <PaginationLink
                    aria-label={`${copy.page} ${number}`}
                    isActive={number === page}
                    href={`?page=${number}`}
                  >
                    {number}
                  </PaginationLink>
                </PaginationItem>
              ))}
              {page < totalPages ? (
                <PaginationItem>
                  <PaginationLink size="default" href={`?page=${page + 1}`}>
                    {copy.next}
                  </PaginationLink>
                </PaginationItem>
              ) : null}
            </PaginationContent>
          </Pagination>
        ) : null}
      </section>
    </>
  );
}
