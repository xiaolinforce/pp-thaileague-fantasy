"use client";
import type { LiveProvider } from "@/lib/live-scores/sources";

import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Clock3,
  ExternalLink,
  MapPin,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useId,
  useMemo,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { AppShell } from "@/components/fantasy/app-shell";
import { FootballTeamMarker } from "@/components/fantasy/football-team-marker";
import { useLanguage, type Language } from "@/components/fantasy/i18n";
import { LiveMatchDialog } from "@/components/fantasy/live-match-dialog";
import {
  InPlayFallbackDisplay,
  LiveScoreDisplay,
  LiveScoreSource,
} from "@/components/fantasy/live-score-display";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import type { ThaiFootballMatch } from "@/data/thai-football";
import type { LiveScore } from "@/lib/live-scores/model";
import type { ProviderFixture } from "@/lib/live-scores/providers";
import {
  liveTeamSides,
  type LiveTeamAliasIndex,
} from "@/lib/live-scores/team-identity";
import { useLiveScores } from "@/lib/live-scores/use-live-scores";
import { useMatchesInPlay } from "@/lib/live-scores/use-matches-in-play";
import {
  adjacentThaiFootballMonth,
  BANGKOK_TIME_ZONE,
  isThaiFootballMonth,
  toThaiFootballMonth,
} from "@/lib/thai-football-month";
import { cn } from "@/lib/utils";
import styles from "./calendar.module.css";

type Team = ThaiFootballMatch["home"];

const dates = {
  th: {
    month: new Intl.DateTimeFormat("th-TH", {
      month: "long",
      timeZone: BANGKOK_TIME_ZONE,
    }),
    date: new Intl.DateTimeFormat("th-TH", {
      dateStyle: "full",
      timeZone: BANGKOK_TIME_ZONE,
    }),
    day: new Intl.DateTimeFormat("th-TH", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: BANGKOK_TIME_ZONE,
    }),
  },
  en: {
    month: new Intl.DateTimeFormat("en-GB", {
      month: "long",
      timeZone: BANGKOK_TIME_ZONE,
    }),
    date: new Intl.DateTimeFormat("en-GB", {
      dateStyle: "full",
      timeZone: BANGKOK_TIME_ZONE,
    }),
    day: new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: BANGKOK_TIME_ZONE,
    }),
  },
};

const kickoffTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: BANGKOK_TIME_ZONE,
});

function pickText(th: string | null, en: string | null, language: Language) {
  return (language === "th" ? th || en : en || th) ?? "";
}

function scoreline(home: number | null, away: number | null) {
  return home !== null && away !== null ? `${home}–${away}` : null;
}

function getMatchState(match: ThaiFootballMatch, language: Language) {
  const score = scoreline(match.homeScore, match.awayScore);
  const labels = {
    cancelled: ["ยกเลิก", "Cancelled"],
    finished: ["จบการแข่งขัน", "Full time"],
    live: ["กำลังแข่ง", "Live"],
    postponed: ["เลื่อนแข่ง", "Postponed"],
    scheduled: ["รอเวลาแข่ง", "Time TBC"],
  };
  const [th, en] = labels[match.status];
  const status = pickText(th, en, language);

  if (match.status === "live" || match.status === "finished") {
    return {
      label: score ?? status,
      accessibleLabel: score ? `${status} ${score}` : status,
    };
  }
  if (match.status === "scheduled" && match.kickoffAt) {
    const time = kickoffTime.format(new Date(match.kickoffAt));
    return {
      label: time,
      accessibleLabel: pickText(
        `เวลาแข่งขัน ${time}`,
        `Kickoff ${time}`,
        language,
      ),
    };
  }
  return { label: status, accessibleLabel: status };
}

function MonthSelector({
  month,
  years,
  pending,
  onChange,
}: {
  month: string;
  years: number[];
  pending: boolean;
  onChange: (month: string) => void;
}) {
  const { language } = useLanguage();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [year, monthNumber] = month.split("-").map(Number);
  const yearOffset = language === "th" ? 543 : 0;
  const previous = adjacentThaiFootballMonth(month, -1);
  const next = adjacentThaiFootballMonth(month, 1);
  const monthName = dates[language].month.format(new Date(`${month}-01`));
  const monthLabel = `${monthName} ${year + yearOffset}`;
  const chooseMonth = pickText(
    "เลือกเดือนและปี",
    "Choose month and year",
    language,
  );

  function selectMonth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selected = toThaiFootballMonth(
      Number(form.get("year")),
      Number(form.get("month")),
    );
    if (!isThaiFootballMonth(selected)) return;
    setOpen(false);
    if (selected !== month) onChange(selected);
  }

  return (
    <div className={`fixture-week-bar ${styles.monthBar}`}>
      <button
        type="button"
        aria-label={pickText("เดือนก่อนหน้า", "Previous month", language)}
        disabled={pending || !previous}
        onClick={() => previous && onChange(previous)}
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <button
              type="button"
              className={styles.monthTrigger}
              aria-label={`${chooseMonth}, ${monthLabel}`}
              disabled={pending}
            />
          }
        >
          <span>
            {pickText("โปรแกรมบอลไทย", "Thai football fixtures", language)}
          </span>
          <strong>
            {monthLabel}
            <ChevronDown size={17} aria-hidden="true" />
          </strong>
        </DialogTrigger>
        <DialogContent
          mobileLayout="sheet"
          className={`product-dialog ${styles.monthDialog}`}
          closeClassName="modal-close"
          closeLabel={pickText("ปิด", "Close", language)}
        >
          <DialogHeader>
            <DialogTitle>{chooseMonth}</DialogTitle>
          </DialogHeader>
          <form key={month} className={styles.monthForm} onSubmit={selectMonth}>
            <div className={styles.monthField}>
              <label htmlFor={`${id}-month`}>
                {pickText("เดือน", "Month", language)}
              </label>
              <Select name="month" defaultValue={String(monthNumber)}>
                <SelectTrigger
                  id={`${id}-month`}
                  className={styles.monthSelect}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  {Array.from({ length: 12 }, (_, index) => (
                    <SelectItem key={index} value={String(index + 1)}>
                      {dates[language].month.format(Date.UTC(2026, index, 1))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className={styles.monthField}>
              <label htmlFor={`${id}-year`}>
                {pickText("ปี (พ.ศ.)", "Year", language)}
              </label>
              <Select name="year" defaultValue={String(year)}>
                <SelectTrigger id={`${id}-year`} className={styles.monthSelect}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  {years.map((optionYear) => (
                    <SelectItem key={optionYear} value={String(optionYear)}>
                      {String(optionYear + yearOffset)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <button type="submit" className="primary-button">
              {pickText("ดูโปรแกรม", "View fixtures", language)}
            </button>
          </form>
        </DialogContent>
      </Dialog>
      <button
        type="button"
        aria-label={pickText("เดือนถัดไป", "Next month", language)}
        disabled={pending || !next}
        onClick={() => next && onChange(next)}
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}

function TeamMarker({
  team,
  name,
  size = "medium",
  className,
}: {
  team: Team;
  name: string;
  size?: "medium" | "large";
  className?: string;
}) {
  return (
    <span className="contents" aria-hidden="true">
      <FootballTeamMarker
        flagCode={team.flagCode}
        color={team.color}
        secondaryColor={team.secondaryColor}
        label={name}
        size={size}
        className={className}
      />
    </span>
  );
}

function ResultDialog({
  match,
  home,
  away,
  competition,
  penaltyLabel,
  children,
}: {
  match: ThaiFootballMatch;
  home: string;
  away: string;
  competition: string;
  penaltyLabel: string | null;
  children: ReactNode;
}) {
  const { language } = useLanguage();
  const score = scoreline(match.homeScore, match.awayScore);
  const penalties = scoreline(match.homePenalties, match.awayPenalties);
  const round = pickText(match.round, match.roundEn, language);
  const venue = pickText(match.venue, match.venueEn, language);
  const showScore =
    score ?? pickText("รอผลการแข่งขัน", "Result pending", language);
  const namesAndScore = `${home} ${score ?? "–"} ${away}`;
  const resultSummary = [namesAndScore, penaltyLabel, competition]
    .filter(Boolean)
    .join(" · ");

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button
            type="button"
            className={`${styles.row} ${styles.interactive} fixture-row--interactive`}
            aria-label={pickText(
              `ดูผลการแข่งขัน ${resultSummary}`,
              `View result: ${resultSummary}`,
              language,
            )}
          />
        }
      >
        {children}
      </DialogTrigger>
      <DialogContent
        mobileLayout="sheet"
        className="product-dialog fixture-match-dialog"
        closeClassName="modal-close"
        closeLabel={pickText("ปิด", "Close", language)}
      >
        <DialogHeader className="fixture-match-heading">
          <DialogTitle>{competition}</DialogTitle>
          <DialogDescription>
            {pickText("จบการแข่งขัน", "Full time", language)}
            {round && ` · ${round}`}
          </DialogDescription>
        </DialogHeader>
        <div className="fixture-match-scoreboard">
          <div className="fixture-match-team">
            <TeamMarker team={match.home} name={home} size="large" />
            <strong>{home}</strong>
          </div>
          <div className="fixture-match-score">
            {score ? <strong>{showScore}</strong> : <small>{showScore}</small>}
            {penalties && (
              <small>
                {pickText(
                  `ดวลจุดโทษ ${penalties}`,
                  `Penalties ${penalties}`,
                  language,
                )}
              </small>
            )}
          </div>
          <div className="fixture-match-team is-away">
            <TeamMarker team={match.away} name={away} size="large" />
            <strong>{away}</strong>
          </div>
        </div>
        <div className="fixture-match-meta">
          <span>
            <CalendarDays size={15} aria-hidden="true" />
            <time dateTime={match.matchDate}>
              {dates[language].date.format(new Date(match.matchDate))}
            </time>
          </span>
          {match.kickoffAt && (
            <span>
              <Clock3 size={15} aria-hidden="true" />
              <time dateTime={match.kickoffAt}>
                {kickoffTime.format(new Date(match.kickoffAt))}
                {pickText(" น.", " ICT", language)}
              </time>
            </span>
          )}
          {venue && (
            <span>
              <MapPin size={15} aria-hidden="true" />
              {venue}
            </span>
          )}
        </div>
        {(match.highlightUrl || match.sourceUrl) && (
          <div className="fixture-match-links">
            {/* Links keep the link role; buttonVariants only supplies the look. */}
            {match.highlightUrl && (
              <a
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "fixture-match-link",
                )}
                href={match.highlightUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <CirclePlay data-icon="inline-start" aria-hidden="true" />
                {pickText("ไฮไลท์", "Highlights", language)}
              </a>
            )}
            {match.sourceUrl && (
              <a
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "fixture-match-link",
                )}
                href={match.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink data-icon="inline-start" aria-hidden="true" />
                {pickText("แหล่งข้อมูลการแข่งขัน", "Match source", language)}
              </a>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MatchTeamName({
  team,
  name,
  language,
}: {
  team: Team;
  name: string;
  language: Language;
}) {
  const shortName = language === "th" ? team.shortNameTh : team.shortNameEn;
  if (!shortName || shortName === name) return <strong>{name}</strong>;

  return (
    <>
      <strong className={styles.fullTeamName} aria-hidden="true">
        {name}
      </strong>
      <strong className={styles.compactTeamName} aria-hidden="true">
        {shortName}
      </strong>
      <span className="sr-only">{name}</span>
    </>
  );
}

function MatchRow({
  match,
  liveScore,
  inPlay,
  providerFixture,
  enabled,
}: {
  match: ThaiFootballMatch;
  liveScore?: LiveScore;
  /** Being played now; shows a fallback pill while no score is known. */
  inPlay: boolean;
  providerFixture?: ProviderFixture;
  enabled: readonly LiveProvider[];
}) {
  const { language } = useLanguage();
  const home = pickText(match.home.name, match.home.nameEn, language);
  const away = pickText(match.away.name, match.away.nameEn, language);
  const competition = pickText(
    match.competition,
    match.competitionEn,
    language,
  );
  const state = getMatchState(match, language);
  const { homePenalties, awayPenalties } = match;
  const penaltyLabel =
    match.status === "finished" &&
    homePenalties !== null &&
    awayPenalties !== null
      ? pickText(
          `จุดโทษ ${homePenalties}-${awayPenalties}`,
          `PEN ${homePenalties}-${awayPenalties}`,
          language,
        )
      : null;
  const displayScore =
    liveScore ??
    (match.status === "live" &&
    match.homeScore !== null &&
    match.awayScore !== null
      ? { phase: "live" as const, home: match.homeScore, away: match.awayScore }
      : null);
  const inPlayFallback = !displayScore && inPlay;
  const stateLabel =
    displayScore || inPlayFallback ? undefined : state.accessibleLabel;
  const stateContent = displayScore ? (
    <LiveScoreDisplay score={displayScore} language={language} />
  ) : inPlayFallback ? (
    <InPlayFallbackDisplay
      kickoffLabel={
        match.kickoffAt
          ? kickoffTime.format(new Date(match.kickoffAt))
          : pickText("รอเวลา", "TBC", language)
      }
      language={language}
    />
  ) : (
    <>
      {state.label}
      {penaltyLabel && (
        <span
          className="fixture-score-penalties fixture-score-shootout"
          aria-hidden="true"
        >
          {penaltyLabel}
        </span>
      )}
    </>
  );

  const content = (
    <>
      <span className={styles.competition}>{competition}</span>
      <span className="fixture-row">
        <span className="fixture-row-mobile-state" aria-label={stateLabel}>
          {stateContent}
        </span>
        <span className="fixture-club home">
          <MatchTeamName team={match.home} name={home} language={language} />
        </span>
        <TeamMarker
          team={match.home}
          name={home}
          className="fixture-club-color fixture-club-color--home"
        />
        <span className="fixture-match-state" aria-label={stateLabel}>
          {stateContent}
        </span>
        <TeamMarker
          team={match.away}
          name={away}
          className="fixture-club-color fixture-club-color--away"
        />
        <span className="fixture-club">
          <MatchTeamName team={match.away} name={away} language={language} />
        </span>
      </span>
    </>
  );

  return match.status === "finished" ? (
    <ResultDialog
      match={match}
      home={home}
      away={away}
      competition={competition}
      penaltyLabel={penaltyLabel}
    >
      {content}
    </ResultDialog>
  ) : displayScore && displayScore.phase !== "finished" ? (
    <LiveMatchDialog
      className={styles.row}
      language={language}
      home={home}
      away={away}
      score={displayScore}
      fixture={providerFixture}
      enabled={enabled}
    >
      {content}
    </LiveMatchDialog>
  ) : (
    <article className={styles.row}>{content}</article>
  );
}

function MonthMatches({
  matches,
  pending,
  enabled,
  aliases,
}: {
  matches: ThaiFootballMatch[];
  pending: boolean;
  enabled: LiveProvider[];
  aliases: LiveTeamAliasIndex;
}) {
  const { language } = useLanguage();
  const listId = useId();
  const [view, setView] = useState<"fixtures" | "results">("fixtures");
  const fixtures = useMemo(
    () =>
      matches.filter(
        ({ status }) =>
          status === "scheduled" || status === "live" || status === "postponed",
      ),
    [matches],
  );
  const results = useMemo(
    () =>
      matches.filter(
        ({ status, homeScore, awayScore }) =>
          status === "finished" && scoreline(homeScore, awayScore) !== null,
      ),
    [matches],
  );
  const hasBothViews = fixtures.length > 0 && results.length > 0;
  const visibleMatches = hasBothViews ? { fixtures, results }[view] : matches;
  const scoreFixtures = useMemo(
    () =>
      pending
        ? []
        : visibleMatches.map((match) => ({
            id: match.id,
            kickoffAt: match.kickoffAt,
            status: match.status,
            homeThai: match.home.name,
            awayThai: match.away.name,
            homeName: match.home.nameEn || match.home.name || "",
            awayName: match.away.nameEn || match.away.name || "",
            competition: match.competitionEn || match.competition,
            organizerMatchId: match.organizerMatchId,
            organizerTournamentId: match.organizerTournamentId,
            teamAliases: liveTeamSides(
              aliases,
              match.home.liveScoreTeamId,
              match.away.liveScoreTeamId,
            ),
          })),
    [visibleMatches, pending, aliases],
  );
  const scores = useLiveScores(scoreFixtures, "/thai-football", enabled);
  const inPlay = useMatchesInPlay(scoreFixtures);
  const eventFixtures = new Map(
    scoreFixtures.map((fixture) => [fixture.id, fixture]),
  );
  const matchesByDate = new Map<string, ThaiFootballMatch[]>();
  for (const match of visibleMatches) {
    const day = matchesByDate.get(match.matchDate);
    if (day) day.push(match);
    else matchesByDate.set(match.matchDate, [match]);
  }
  const days = [...matchesByDate];
  if (hasBothViews && view === "results") days.reverse();

  return (
    <>
      {hasBothViews && (
        <div
          className="mb-4 flex flex-wrap justify-center gap-2"
          role="group"
          aria-label={pickText("มุมมองรายการแข่ง", "Match view", language)}
        >
          <Button
            type="button"
            className="min-h-11"
            variant={view === "fixtures" ? "default" : "outline"}
            aria-pressed={view === "fixtures"}
            aria-controls={listId}
            disabled={pending}
            onClick={() => setView("fixtures")}
          >
            {pickText("โปรแกรมแข่ง", "Fixtures", language)}
          </Button>
          <Button
            type="button"
            className="min-h-11"
            variant={view === "results" ? "default" : "outline"}
            aria-pressed={view === "results"}
            aria-controls={listId}
            disabled={pending}
            onClick={() => setView("results")}
          >
            {pickText("ผลการแข่งขัน", "Results", language)}
          </Button>
        </div>
      )}
      <div className="fixtures-layout">
        <section
          id={listId}
          className="product-card fixture-list-card"
          aria-label={pickText("รายการแข่งขัน", "Matches", language)}
          aria-busy={pending}
        >
          {pending && (
            <div className={styles.pending} role="status">
              {pickText("กำลังโหลดโปรแกรม…", "Loading fixtures…", language)}
            </div>
          )}
          {days.map(([date, day]) => (
            <div className="fixture-day-group" key={date}>
              <h2 className="match-day">
                <time dateTime={date}>
                  {dates[language].day.format(new Date(date))}
                </time>
              </h2>
              {day.map((match) => (
                <MatchRow
                  key={match.id}
                  match={match}
                  liveScore={scores.get(match.id)}
                  inPlay={inPlay.has(match.id)}
                  providerFixture={eventFixtures.get(match.id)}
                  enabled={enabled}
                />
              ))}
            </div>
          ))}
          {days.length === 0 && (
            <div className="inline-empty-state large" role="status">
              <CalendarDays aria-hidden="true" />
              <strong>
                {pickText(
                  "ยังไม่มีโปรแกรมในเดือนนี้",
                  "No fixtures this month",
                  language,
                )}
              </strong>
              <span>
                {pickText(
                  "ลองเลือกเดือนอื่น",
                  "Choose another month",
                  language,
                )}
              </span>
            </div>
          )}
        </section>
      </div>
      <LiveScoreSource language={language} scores={scores} />
    </>
  );
}

export default function ThaiFootballCalendar({
  month,
  matches,
  years,
  enabled,
  aliases,
}: {
  month: string;
  matches: ThaiFootballMatch[];
  years: number[];
  enabled: LiveProvider[];
  aliases: LiveTeamAliasIndex;
}) {
  const { language } = useLanguage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function changeMonth(value: string) {
    startTransition(() =>
      router.push(`/thai-football?month=${value}`, { scroll: false }),
    );
  }

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content fixtures-page">
        <h1 className="sr-only">
          {pickText("โปรแกรมบอลไทย", "Thai football fixtures", language)}
        </h1>
        <MonthSelector
          month={month}
          years={years}
          pending={pending}
          onChange={changeMonth}
        />
        <MonthMatches
          key={month}
          matches={matches}
          pending={pending}
          enabled={enabled}
          aliases={aliases}
        />
      </main>
    </AppShell>
  );
}
