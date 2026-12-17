"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type RefObject,
} from "react";
import { FootballTeamMarker } from "@/components/fantasy/football-team-marker";
import { NewsMotionGroupButton } from "@/components/news/news-motion-group";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
const desktopMedia = "(min-width: 80rem)";

function SelectedTeamMarkers({
  teams,
}: {
  teams: { value: string; name: string; marker: ReactNode }[];
}) {
  const rowRef = useRef<HTMLSpanElement>(null);
  const markerProbeRef = useRef<HTMLSpanElement>(null);
  const countProbeRef = useRef<HTMLSpanElement>(null);
  const [visibleCount, setVisibleCount] = useState(1);
  const total = teams.length;

  useEffect(() => {
    const row = rowRef.current;
    const marker = markerProbeRef.current;
    const counter = countProbeRef.current;
    if (!row || !marker || !counter) return;

    const update = () => {
      const width = row.getBoundingClientRect().width;
      const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
      const slotWidth = marker.getBoundingClientRect().width + gap;
      if (slotWidth === 0) return;
      let count = Math.min(total, Math.floor((width + gap) / slotWidth));

      // Reserve the exact width of the remaining-count label before fitting
      // the final marker, including another gap when the label is present.
      while (count > 0 && count < total) {
        counter.textContent = `+${total - count}`;
        if (count * slotWidth + counter.getBoundingClientRect().width <= width)
          break;
        count--;
      }
      setVisibleCount(count);
    };

    const frame = window.requestAnimationFrame(update);
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(row);
    observer?.observe(counter);
    if (!observer) window.addEventListener("resize", update);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [total]);

  const remaining = total - visibleCount;
  return (
    <span ref={rowRef} className={styles.filterTeamMarkers} aria-hidden="true">
      <span
        ref={markerProbeRef}
        className={`club-color color-small ${styles.filterTeamProbe}`}
      />
      <span ref={countProbeRef} className={styles.filterTeamProbe} />
      {teams.slice(0, visibleCount).map(({ value, name, marker }) => (
        <span key={value} title={name} className={styles.filterTeamMarker}>
          {marker}
        </span>
      ))}
      {remaining > 0 && (
        <span className={styles.filterTeamOverflow}>+{remaining}</span>
      )}
    </span>
  );
}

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
  const desktopInput = useRef<HTMLInputElement>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState({
    query: search.query,
    tags: search.tags,
  });
  const appliedHref = newsHref(search);
  const [seenHref, setSeenHref] = useState(appliedHref);
  const [requestedHref, setRequestedHref] = useState(newsHref(draft));

  useEffect(() => {
    if (!sheetOpen) return;
    const desktop = window.matchMedia(desktopMedia);
    const closeOnDesktop = () => {
      if (desktop.matches) setSheetOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    closeOnDesktop();
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [sheetOpen]);

  if (seenHref !== appliedHref) {
    setSeenHref(appliedHref);
    // Keep typing uninterrupted when our own navigation finishes. Other links
    // and browser history restore the controls from the newly applied URL.
    if (appliedHref !== requestedHref) {
      const restored = { query: search.query, tags: search.tags };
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
  const draftHref = newsHref({ query: draft.query.trim(), tags: draft.tags });
  useEffect(() => {
    if (composing || requestedHref === draftHref) return;
    const timer = window.setTimeout(() => navigate(draftHref), searchDelay);
    return () => window.clearTimeout(timer);
  }, [composing, draftHref, navigate, requestedHref]);

  const th = language === "th";
  const searchLabel = th ? "ค้นหาข่าว" : "Search news";
  const filtersLabel = th ? "ค้นหาและกรองข่าว" : "Search and filter news";
  const options = tags.map(
    ({ key, nameTh, nameEn, color, secondaryColor, flagCode }) => {
      const name = th ? nameTh : nameEn;
      const marker = (
        <FootballTeamMarker
          color={color}
          secondaryColor={secondaryColor}
          flagCode={flagCode}
          label={name}
          size="small"
        />
      );
      return {
        value: key,
        name,
        marker,
        label: (
          <span className={styles.filterTeam}>
            <span className="contents" aria-hidden="true">
              {marker}
            </span>
            <span className={styles.filterTeamName}>{name}</span>
          </span>
        ),
      };
    },
  );
  const selected = options.filter(({ value }) => draft.tags.includes(value));
  const selectedNames = selected.map(({ name }) => name).join(", ");
  const hasFilters = Boolean(draft.query.trim() || draft.tags.length);

  const renderClearFilters = (input: RefObject<HTMLInputElement | null>) => (
    <Button
      type="button"
      variant="outline"
      disabled={!hasFilters}
      className="h-10"
      onClick={() => {
        setDraft({ query: "", tags: [] });
        navigate(newsHref());
        input.current?.focus({ preventScroll: true });
      }}
    >
      {th ? "ล้างตัวกรอง" : "Clear filters"}
    </Button>
  );

  const renderFilters = (
    id: string,
    input: RefObject<HTMLInputElement | null>,
    className: string,
    actions?: ReactNode,
  ) => (
    <div role="search" aria-label={filtersLabel} className={className}>
      <div className={styles.filterField}>
        <label htmlFor={`${id}-query`}>{searchLabel}</label>
        <Input
          id={`${id}-query`}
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
        <label id={`${id}-team-label`} htmlFor={`${id}-team`}>
          {th ? "ทีมที่เกี่ยวข้อง" : "Related team"}
        </label>
        <Select
          multiple
          items={options}
          value={draft.tags}
          onValueChange={(tags) => {
            setDraft({ ...draft, tags });
            navigate(newsHref({ query: draft.query.trim(), tags }));
          }}
        >
          <SelectTrigger
            id={`${id}-team`}
            aria-labelledby={`${id}-team-label`}
            aria-describedby={
              selected.length ? `${id}-team-selection` : undefined
            }
            className="w-full min-w-0 data-[size=default]:h-10"
          >
            <SelectValue className="min-w-0">
              {selected.length > 1 ? (
                <SelectedTeamMarkers teams={selected} />
              ) : (
                (selected[0]?.label ?? (th ? "ทุกทีม" : "All teams"))
              )}
            </SelectValue>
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
        {selected.length > 0 && (
          <span id={`${id}-team-selection`} className="sr-only">
            {selectedNames}
          </span>
        )}
      </div>
      {actions}
      <span role="status" className="sr-only">
        {pending ? (th ? "กำลังกรองข่าว" : "Filtering news") : ""}
      </span>
    </div>
  );

  return (
    <>
      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <header className={`reading-page-header ${styles.newsHeader}`}>
          <h1>{th ? "ข่าวสาร" : "News"}</h1>
          <div className={styles.newsHeaderActions}>
            <NewsMotionGroupButton language={language} />
            <DialogTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-lg"
                  className="size-11 desktop:hidden"
                />
              }
              aria-label={searchLabel}
            >
              <SearchIcon className="size-5" aria-hidden="true" />
            </DialogTrigger>
          </div>
        </header>
        <DialogContent
          className="product-dialog"
          mobileLayout="sheet"
          sheetOnTablet
          closeLabel={th ? "ปิดตัวกรองข่าว" : "Close news filters"}
          sheetFooter={
            <DialogFooter className={styles.sheetActions}>
              {renderClearFilters(sheetInput)}
              <DialogClose
                render={<Button type="button" className="ms-auto" />}
              >
                {th ? "ค้นหา" : "Search"}
              </DialogClose>
            </DialogFooter>
          }
          finalFocus={() =>
            window.matchMedia(desktopMedia).matches
              ? desktopInput.current
              : true
          }
        >
          <DialogHeader>
            <DialogTitle>{filtersLabel}</DialogTitle>
          </DialogHeader>
          {renderFilters("news-sheet", sheetInput, styles.filter)}
        </DialogContent>
      </Dialog>
      {renderFilters(
        "news",
        desktopInput,
        `product-card ${styles.filter} ${styles.inlineFilter}`,
        <div className={styles.filterActions}>
          {renderClearFilters(desktopInput)}
        </div>,
      )}
    </>
  );
}
