"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { FootballTeamMarker } from "@/components/fantasy/football-team-marker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { getNewsTeamFilterOptions } from "@/data/news";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { newsHref, type NewsSearch } from "@/components/news/news-urls";
import styles from "@/components/news/news.module.css";

const searchDelay = 300;

export function NewsFilters({
  language,
  search,
  tags,
}: {
  language: InterfaceLanguage;
  search: NewsSearch;
  tags: Awaited<ReturnType<typeof getNewsTeamFilterOptions>>;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState({ query: search.query, tag: search.tag });
  const appliedHref = newsHref(search);
  const [seenHref, setSeenHref] = useState(appliedHref);
  const [requestedHref, setRequestedHref] = useState(newsHref(draft));

  if (seenHref !== appliedHref) {
    setSeenHref(appliedHref);
    // Keep typing uninterrupted when our own navigation finishes. Other links
    // and browser history restore the controls from the newly applied URL.
    if (appliedHref !== requestedHref) {
      const restored = { query: search.query, tag: search.tag };
      setDraft(restored);
      setRequestedHref(newsHref(restored));
    }
  }

  const navigate = useCallback(
    (href: string) => {
      if (href === requestedHref) return;
      setRequestedHref(href);
      startTransition(() => router.replace(href, { scroll: false }));
    },
    [requestedHref, router],
  );
  const draftHref = newsHref({ query: draft.query.trim(), tag: draft.tag });
  useEffect(() => {
    if (composing || requestedHref === draftHref) return;
    const timer = window.setTimeout(() => navigate(draftHref), searchDelay);
    return () => window.clearTimeout(timer);
  }, [composing, draftHref, navigate, requestedHref]);

  const th = language === "th";
  const allTeams = th ? "ทุกทีม" : "All teams";
  const options = [
    { value: "", name: allTeams, label: allTeams },
    ...tags.map(({ key, nameTh, nameEn, color, secondaryColor, flagCode }) => {
      const name = th ? nameTh : nameEn;
      return {
        value: key,
        name,
        label: (
          <span className={styles.filterTeam}>
            <span className="contents" aria-hidden="true">
              <FootballTeamMarker
                color={color}
                secondaryColor={secondaryColor}
                flagCode={flagCode}
                label={name}
                size="small"
              />
            </span>
            <span className={styles.filterTeamName}>{name}</span>
          </span>
        ),
      };
    }),
  ];

  return (
    <div
      role="search"
      aria-label={th ? "ค้นหาและกรองข่าว" : "Search and filter news"}
      className={`product-card ${styles.filter}`}
    >
      <div className={styles.filterField}>
        <label htmlFor="news-query">{th ? "ค้นหาข่าว" : "Search news"}</label>
        <Input
          id="news-query"
          type="search"
          ref={input}
          value={draft.query}
          onChange={(event) => {
            const query = event.currentTarget.value;
            setDraft((current) => ({ ...current, query }));
          }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(event) => {
            const query = event.currentTarget.value;
            setDraft((current) => ({ ...current, query }));
            setComposing(false);
          }}
          maxLength={120}
          className="h-10"
        />
      </div>
      <div className={styles.filterField}>
        <label id="news-team-label" htmlFor="news-team">
          {th ? "ทีมที่เกี่ยวข้อง" : "Related team"}
        </label>
        <Select
          items={options}
          value={draft.tag}
          onValueChange={(tag) => {
            if (tag === null) return;
            setDraft({ ...draft, tag });
            navigate(newsHref({ query: draft.query.trim(), tag }));
          }}
        >
          <SelectTrigger
            id="news-team"
            aria-labelledby="news-team-label"
            className="w-full min-w-0 data-[size=default]:h-10"
          >
            <SelectValue className="min-w-0" />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {options.map(({ value, name, label }) => (
              <SelectItem
                key={value}
                value={value}
                label={name}
                className={styles.filterTeamOption}
              >
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {(draft.query || draft.tag) && (
        <div className={styles.filterActions}>
          <Button
            type="button"
            variant="ghost"
            className="h-10"
            onClick={() => {
              setDraft({ query: "", tag: "" });
              navigate(newsHref());
              input.current?.focus({ preventScroll: true });
            }}
          >
            {th ? "ล้างตัวกรอง" : "Clear filters"}
          </Button>
        </div>
      )}
      <span role="status" className="sr-only">
        {pending ? (th ? "กำลังกรองข่าว" : "Filtering news") : ""}
      </span>
    </div>
  );
}
