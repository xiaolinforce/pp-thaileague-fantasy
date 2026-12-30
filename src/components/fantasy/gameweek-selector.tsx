"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/components/fantasy/i18n";

export function GameweekSelector({
  week,
  index,
  count,
  onChange,
}: {
  week: number | "makeup";
  index: number;
  count: number;
  onChange: (index: number) => void;
}) {
  const { language } = useLanguage();
  const label =
    week === "makeup"
      ? language === "th"
        ? "ตกค้าง"
        : "Make-up"
      : String(week).padStart(2, "0");
  return (
    <div
      className="fixture-week-bar"
      role="group"
      aria-label={`Gameweek ${label}`}
    >
      <button
        type="button"
        onClick={() => onChange(index - 1)}
        disabled={index <= 0}
        aria-label={
          language === "th" ? "Gameweek ก่อนหน้า" : "Previous Gameweek"
        }
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <div aria-live="polite" aria-atomic="true">
        <span>GAMEWEEK</span>
        <strong>{label}</strong>
      </div>
      <button
        type="button"
        onClick={() => onChange(index + 1)}
        disabled={index >= count - 1}
        aria-label={language === "th" ? "Gameweek ถัดไป" : "Next Gameweek"}
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}
