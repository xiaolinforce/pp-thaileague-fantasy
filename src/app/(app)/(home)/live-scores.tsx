"use client";

import { createContext, useContext, type ReactNode } from "react";
import { LiveScoreDisplay } from "@/components/fantasy/live-score-display";
import type { AppLanguage } from "@/lib/competition-types";
import type { LiveScore } from "@/lib/live-scores/model";
import type { ProviderFixture } from "@/lib/live-scores/providers";
import type { LiveProvider } from "@/lib/live-scores/sources";
import { useLiveScores } from "@/lib/live-scores/use-live-scores";
import { cn } from "@/lib/utils";

const LiveScoresContext = createContext<{
  language: AppLanguage;
  scores: ReadonlyMap<string, LiveScore>;
}>({ language: "th", scores: new Map() });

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
  return (
    <LiveScoresContext value={{ language, scores }}>
      {children}
    </LiveScoresContext>
  );
}

/**
 * A match-state cell that swaps the server label for a live score. Like the
 * fixture calendars, a live score has no pill: `toneClassName` styles only
 * the server label.
 */
export function LiveMatchState({
  fixtureId,
  as: Tag,
  className,
  toneClassName,
  accessibleLabel,
  children,
}: {
  fixtureId: string;
  as: "span" | "b";
  className: string;
  toneClassName?: string;
  accessibleLabel?: string;
  children: ReactNode;
}) {
  const { language, scores } = useContext(LiveScoresContext);
  const score = scores.get(fixtureId);
  if (score) {
    return (
      <Tag className={className}>
        <LiveScoreDisplay score={score} language={language} />
      </Tag>
    );
  }
  return (
    <Tag className={cn(className, toneClassName)} aria-label={accessibleLabel}>
      {children}
    </Tag>
  );
}
