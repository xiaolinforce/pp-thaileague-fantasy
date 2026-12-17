"use client";

import { createContext, Fragment, useContext, type ReactNode } from "react";
import { LiveMatchDialog } from "@/components/fantasy/live-match-dialog";
import {
  InPlayFallbackDisplay,
  LiveScoreDisplay,
} from "@/components/fantasy/live-score-display";
import type { AppLanguage } from "@/lib/competition-types";
import {
  liveFirstMatches,
  type LiveFirstMatch,
} from "@/lib/live-scores/live-first";
import type { LiveScore } from "@/lib/live-scores/model";
import type { ProviderFixture } from "@/lib/live-scores/providers";
import type { LiveProvider } from "@/lib/live-scores/sources";
import { useLiveScores } from "@/lib/live-scores/use-live-scores";
import { useMatchesInPlay } from "@/lib/live-scores/use-matches-in-play";
import { BANGKOK_TIME_ZONE } from "@/lib/thai-football-month";
import { cn } from "@/lib/utils";
import styles from "./home.module.css";

const LiveScoresContext = createContext<{
  language: AppLanguage;
  scores: ReadonlyMap<string, LiveScore>;
  /** Matches being played now, whether or not a live score arrived. */
  inPlay: ReadonlySet<string>;
  fixtures: readonly ProviderFixture[];
  enabled: readonly LiveProvider[];
}>({
  language: "th",
  scores: new Map(),
  inPlay: new Set(),
  fixtures: [],
  enabled: [],
});

const kickoffTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: BANGKOK_TIME_ZONE,
});

/**
 * Polls the same live-score sources as the fixture calendars for one home
 * card. The source credit appears only on the calendars.
 */
export function HomeLiveScores({
  fixtures,
  enabled,
  language,
  children,
}: {
  fixtures: readonly ProviderFixture[];
  enabled: readonly LiveProvider[];
  language: AppLanguage;
  children: ReactNode;
}) {
  const scores = useLiveScores(fixtures, "/", enabled);
  const inPlay = useMatchesInPlay(fixtures);
  return (
    <LiveScoresContext value={{ language, scores, inPlay, fixtures, enabled }}>
      {children}
    </LiveScoresContext>
  );
}

export type HomeMatchEntry = LiveFirstMatch & {
  /** The competition heading the row is listed under. */
  group: string;
  row: ReactNode;
};

/**
 * Shows at most `limit` matches: those with a live score or in play first,
 * then kickoffs still to come, then results, each in kickoff order, grouped by
 * competition in that order. Reorders as the card's live-score poll reports
 * and as kickoffs pass.
 */
export function HomeLiveFirstMatches({
  matches,
  limit,
}: {
  /** In kickoff order. */
  matches: readonly HomeMatchEntry[];
  limit: number;
}) {
  const { scores, inPlay } = useContext(LiveScoresContext);
  const groups = new Map<string, HomeMatchEntry[]>();
  const ranked = matches.map((match) =>
    !match.live && inPlay.has(match.id) ? { ...match, live: true } : match,
  );
  for (const match of liveFirstMatches(ranked, scores, limit))
    groups.set(match.group, [...(groups.get(match.group) ?? []), match]);

  return (
    <div className={styles.fixtureBody} aria-live="polite">
      {[...groups.entries()].map(([group, entries]) => (
        <div key={group} className={styles.fixtureDay}>
          <h3 className={styles.fixtureDate}>{group}</h3>
          <ul className={styles.fixtureList}>
            {entries.map((entry) => (
              <Fragment key={entry.id}>{entry.row}</Fragment>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * A match-state cell that swaps the server label for a live score, or, while
 * a match is in play with no score at all, for the calendars' in-play pill
 * above the kickoff time. Like the fixture calendars, a live score has no
 * tone: `toneClassName` styles only the server label.
 */
export function LiveMatchState({
  fixtureId,
  as: Tag,
  className,
  toneClassName,
  accessibleLabel,
  hasStoredLiveScore = false,
  children,
}: {
  fixtureId: string;
  as: "span" | "b";
  className: string;
  toneClassName?: string;
  accessibleLabel?: string;
  /** `children` already show a stored in-progress score. */
  hasStoredLiveScore?: boolean;
  children: ReactNode;
}) {
  const { language, scores, inPlay, fixtures } = useContext(LiveScoresContext);
  const score = scores.get(fixtureId);
  if (score) {
    return (
      <Tag className={className}>
        <LiveScoreDisplay score={score} language={language} />
      </Tag>
    );
  }
  if (!hasStoredLiveScore && inPlay.has(fixtureId)) {
    const kickoffAt = fixtures.find(({ id }) => id === fixtureId)?.kickoffAt;
    return (
      <Tag className={className}>
        <InPlayFallbackDisplay
          kickoffLabel={
            kickoffAt
              ? kickoffTime.format(new Date(kickoffAt))
              : language === "th"
                ? "รอเวลา"
                : "TBC"
          }
          language={language}
        />
      </Tag>
    );
  }
  return (
    <Tag className={cn(className, toneClassName)} aria-label={accessibleLabel}>
      {children}
    </Tag>
  );
}

export function HomeLiveMatchRow({
  fixtureId,
  className,
  home,
  away,
  storedScore,
  children,
}: {
  fixtureId: string;
  className: string;
  home: string;
  away: string;
  storedScore?: { phase: "live"; home: number; away: number };
  children: ReactNode;
}) {
  const { language, scores, fixtures, enabled } = useContext(LiveScoresContext);
  const score = scores.get(fixtureId) ?? storedScore;
  if (!score || score.phase === "finished") {
    return <div className={className}>{children}</div>;
  }
  const fixture = fixtures.find(({ id }) => id === fixtureId);
  return (
    <LiveMatchDialog
      className={className}
      language={language}
      home={home}
      away={away}
      score={score}
      fixture={fixture}
      enabled={enabled}
    >
      {children}
    </LiveMatchDialog>
  );
}
