"use client";

import { AppShell } from "@/components/fantasy/app-shell";
import { useLanguage } from "@/components/fantasy/i18n";
import { NotFoundState } from "@/components/fantasy/not-found-state";

export default function NewsNotFound() {
  const { language } = useLanguage();
  const th = language === "th";

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content">
        <NotFoundState
          title={th ? "ไม่พบข่าวนี้" : "Article not found"}
          description={
            th
              ? "ข่าวอาจถูกลบไปแล้วหรือลิงก์ไม่ถูกต้อง ลองดูข่าวล่าสุดจากหน้ารวมข่าว"
              : "This article may have been removed, or the link may be incorrect. Try the latest stories instead."
          }
          action={{
            href: "/news",
            label: th ? "ดูข่าวทั้งหมด" : "Browse all news",
          }}
          secondaryAction={{
            href: "/",
            label: th ? "กลับหน้าหลัก" : "Back to home",
          }}
        />
      </main>
    </AppShell>
  );
}
