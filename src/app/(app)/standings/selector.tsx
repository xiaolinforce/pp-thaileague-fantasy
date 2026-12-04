"use client";

import { ChevronDown } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LeagueTableData } from "@/data/standings";
import { localize } from "@/lib/competition-types";
import styles from "./standings.module.css";

export function StandingsSelector({
  catalog,
  selection,
  competitionLabel,
  seasonLabel,
  pending,
  onSelect,
}: {
  catalog: LeagueTableData["catalog"];
  selection: LeagueTableData["selection"];
  competitionLabel: string;
  seasonLabel: string | null;
  pending: boolean;
  onSelect: (selection: LeagueTableData["selection"]) => void;
}) {
  const { language } = useLanguage();
  const text = (th: string, en: string) => (language === "th" ? th : en);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(selection);
  const seasons =
    catalog.find((option) => option.slug === draft.competition)?.seasons ?? [];
  const dialogTitle = text("เลือกตารางคะแนน", "Choose a league table");

  function changeOpen(nextOpen: boolean) {
    if (nextOpen) {
      if (pending) return;
      setDraft(selection);
    }
    setOpen(nextOpen);
  }

  function changeCompetition(slug: string | null) {
    const next = catalog.find((option) => option.slug === slug);
    if (!next) return;
    const season =
      next.seasons.find((option) => option.isCurrent) ?? next.seasons[0];
    if (season) setDraft({ competition: next.slug, season: season.slug });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!seasons.some((season) => season.slug === draft.season)) return;
    setOpen(false);
    onSelect(draft);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className={styles.selectorTrigger}
          />
        }
        aria-label={[competitionLabel, seasonLabel, dialogTitle]
          .filter(Boolean)
          .join(", ")}
        aria-disabled={pending}
      >
        <span className={styles.selectorLabels}>
          <span>{competitionLabel}</span>
          {seasonLabel && (
            <span className={styles.selectorSeason}>({seasonLabel})</span>
          )}
        </span>
        <ChevronDown aria-hidden="true" />
      </DialogTrigger>
      <DialogContent
        mobileLayout="sheet"
        className={`product-dialog ${styles.selectorDialog}`}
        closeLabel={text("ปิด", "Close")}
      >
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>
        <form className={styles.selectorForm} onSubmit={submit}>
          <div className={styles.selectorField}>
            <label htmlFor={`${id}-competition`}>
              {text("รายการ", "Competition")}
            </label>
            <Select value={draft.competition} onValueChange={changeCompetition}>
              <SelectTrigger id={`${id}-competition`} className={styles.select}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                {catalog.map((option) => (
                  <SelectItem
                    key={option.slug}
                    value={option.slug}
                    className="whitespace-normal break-words"
                  >
                    {localize(option.name, language)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={styles.selectorField}>
            <label htmlFor={`${id}-season`}>{text("ฤดูกาล", "Season")}</label>
            <Select
              value={draft.season}
              onValueChange={(season) =>
                season && setDraft({ ...draft, season })
              }
            >
              <SelectTrigger id={`${id}-season`} className={styles.select}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                {seasons.map((option) => (
                  <SelectItem
                    key={option.slug}
                    value={option.slug}
                    className="whitespace-normal break-words"
                  >
                    {localize(option.name, language)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className={styles.submit}>
            {text("แสดงตาราง", "Show table")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
