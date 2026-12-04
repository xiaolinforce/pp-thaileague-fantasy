"use client";

import Link from "next/link";
import { AppShell } from "@/components/fantasy/app-shell";
import { useLanguage } from "@/components/fantasy/i18n";
import { buttonVariants } from "@/components/ui/button";

export default function NewsNotFound() {
  const { language } = useLanguage();
  const th = language === "th";

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content">
        <section className="product-card inline-empty-state large">
          <h1>{th ? "ไม่พบข่าวนี้" : "Article not found"}</h1>
          <Link href="/news" className={buttonVariants({ variant: "outline" })}>
            {th ? "ดูข่าวทั้งหมด" : "Browse all news"}
          </Link>
        </section>
      </main>
    </AppShell>
  );
}
