"use client";

import { CompetitionError } from "@/components/fantasy/data-state";
import { useLanguage } from "@/components/fantasy/i18n";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const { language } = useLanguage();
  return (
    <CompetitionError
      reset={reset}
      description={
        language === "th"
          ? "กรุณาลองโหลดโปรแกรมบอลไทยอีกครั้ง"
          : "Try loading the Thai football fixtures again."
      }
    />
  );
}
