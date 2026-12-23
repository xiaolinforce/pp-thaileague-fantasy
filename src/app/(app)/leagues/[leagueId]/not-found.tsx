"use client";

import { AppShell } from "@/components/fantasy/app-shell";
import { useLanguage } from "@/components/fantasy/i18n";
import { NotFoundState } from "@/components/fantasy/not-found-state";

export default function LeagueNotFound() {
  const { language } = useLanguage();
  const th = language === "th";

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content">
        <NotFoundState
          title={th ? "ไม่พบลีกนี้" : "League not found"}
          description={
            th
              ? "ลีกอาจถูกลบไปแล้ว หรือทีมของคุณไม่ได้เป็นสมาชิกของลีกนี้"
              : "The league may have been deleted, or your team is not a member."
          }
          action={{
            href: "/leagues",
            label: th ? "ดูลีกของฉัน" : "View my leagues",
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
