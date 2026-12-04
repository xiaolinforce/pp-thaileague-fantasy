"use client";

import { CompetitionError } from "@/components/fantasy/data-state";
import { useLanguage } from "@/components/fantasy/i18n";

export default function NewsError({ reset }: { reset: () => void }) {
  const { language } = useLanguage();
  const th = language === "th";

  return (
    <CompetitionError
      reset={reset}
      title={th ? "โหลดข่าวไม่สำเร็จ" : "Could not load the news"}
      description={
        th ? "กรุณาลองโหลดข่าวอีกครั้ง" : "Try loading the news again."
      }
    />
  );
}
