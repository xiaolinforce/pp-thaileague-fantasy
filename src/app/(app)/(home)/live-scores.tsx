"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  LiveScoreDisplay,
  LiveScoreSource,
} from "@/components/fantasy/live-score-display";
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
 * card, and credits the sources below it while a running score is shown.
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
      <LiveScoreSource language={language} scores={scores} showLabel={false} />
    </LiveScoresContext>
  );
}

/** A match-state cell that swaps the server label for a live score. */
export function LiveMatchState({
  fixtureId,
  as: Tag,
  className,
  liveClassName,
  accessibleLabel,
  children,
}: {
  fixtureId: string;
  as: "span" | "b";
  className: string;
  liveClassName: string;
  accessibleLabel?: string;
  children: ReactNode;
}) {
  const { language, scores } = useContext(LiveScoresContext);
  const score = scores.get(fixtureId);
  if (score) {
    return (
      <Tag className={cn(className, liveClassName)}>
        <LiveScoreDisplay score={score} language={language} />
      </Tag>
    );
  }
  return (
    <Tag className={className} aria-label={accessibleLabel}>
      {children}
    </Tag>
  );
}
