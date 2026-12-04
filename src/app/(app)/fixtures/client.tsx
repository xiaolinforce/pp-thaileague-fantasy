"use client";

import Link from "next/link";
import { AppShell } from "@/components/fantasy/app-shell";
import {
  FixturesBrowser,
  type FixturesPageData,
} from "@/components/fantasy/fixtures-browser";
import { useLanguage } from "@/components/fantasy/i18n";
import { buttonVariants } from "@/components/ui/button";

export default function FixturesClient({ data }: { data: FixturesPageData }) {
  const { language } = useLanguage();
  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content fixtures-page">
        <FixturesBrowser data={data} />
        <Link
          href="/standings"
          prefetch={false}
          className={buttonVariants({
            variant: "link",
            className: "mt-2 h-11 px-0 underline",
          })}
        >
          {language === "th" ? "ดูตารางคะแนน" : "View standings"}
        </Link>
      </main>
    </AppShell>
  );
}
