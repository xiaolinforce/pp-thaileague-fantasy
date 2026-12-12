"use client";

import { useEffect, useState } from "react";
import { createLiveScoreDiagnostics, type LiveScorePage } from "./diagnostics";
import { watchScoreExpiry } from "./display";
import {
  FINAL_SCORE_RETENTION_MS,
  rememberFinalScores,
  restoreFinalScores,
} from "./final-scores";
import { isLiveCandidate, liveScoreExpiresAt, type LiveScore } from "./model";
import type { ProviderFixture } from "./providers";
import { createScorePoll, POLL_INTERVAL_MS } from "./poll";
import type { LiveProvider } from "./sources";
const MAX_TIMER_MS = 2_147_483_647;
const emptyScores: ReadonlyMap<string, LiveScore> = new Map();

export function useLiveScores(
  fixtures: readonly ProviderFixture[],
  page: LiveScorePage,
  enabled: readonly LiveProvider[],
) {
  const [result, setResult] = useState<{
    fixtures: readonly ProviderFixture[];
    enabled: readonly LiveProvider[];
    scores: ReadonlyMap<string, LiveScore>;
  } | null>(null);

  useEffect(() => {
    if (!enabled.length) return;
    let scores = emptyScores;
    let stopExpiry: (() => void) | undefined;
    let lastConfirmed = restoreFinalScores(fixtures, enabled, Date.now());
    let timer: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    let disposed = false;
    const diagnostics = createLiveScoreDiagnostics(page);

    function display(current: ReadonlyMap<string, LiveScore>) {
      if (current.size || scores.size)
        setResult({ fixtures, enabled, scores: current });
      scores = current;
    }

    function retainedFinals(now: number) {
      const finals = new Map<string, LiveScore>();
      for (const fixture of fixtures) {
        const score = lastConfirmed.get(fixture.id);
        if (
          score?.phase === "finished" &&
          isLiveCandidate(fixture, now, FINAL_SCORE_RETENTION_MS)
        )
          finals.set(fixture.id, score);
      }
      return finals;
    }

    async function poll() {
      if (disposed || document.hidden || !navigator.onLine) return;
      const started = Date.now();
      const controller = new AbortController();
      active = controller;
      const readScore = createScorePoll(enabled, controller.signal, started);
      const next = retainedFinals(started);
      const candidates = fixtures.filter(
        (fixture) => !next.has(fixture.id) && isLiveCandidate(fixture, started),
      );
      const history = new Map(next);
      const newFinals: LiveScore[] = [];
      const attempts = await Promise.all(
        candidates.map(async (fixture) => {
          const previous = lastConfirmed.get(fixture.id);
          const attempt = await readScore(fixture, previous);
          const { score } = attempt;
          if (score) {
            next.set(fixture.id, score);
            history.set(fixture.id, score);
            if (score.phase === "finished") newFinals.push(score);
          } else if (previous && liveScoreExpiresAt(previous) > Date.now()) {
            // After a failed round, compare the next report with the last accepted score.
            history.set(fixture.id, previous);
          }
          return attempt;
        }),
      );
      if (disposed || controller.signal.aborted) return;
      rememberFinalScores(newFinals, Date.now());
      const displayed = scores;
      stopExpiry?.();
      stopExpiry = watchScoreExpiry(next, display);
      if (!document.hidden && navigator.onLine) {
        const finishedAt = Date.now();
        for (const attempt of attempts) {
          diagnostics.record({
            ...attempt,
            score: scores.get(attempt.fixture.id),
            displayedScore: displayed.get(attempt.fixture.id),
            startedAt: started,
            finishedAt,
          });
        }
      }
      lastConfirmed = history;

      const now = Date.now();
      let nextCheck = Infinity;
      for (const fixture of fixtures) {
        if (!fixture.kickoffAt) continue;
        const kickoff = Date.parse(fixture.kickoffAt);
        if (scores.get(fixture.id)?.phase === "finished") {
          nextCheck = Math.min(
            nextCheck,
            kickoff + FINAL_SCORE_RETENTION_MS + 1,
          );
        } else if (kickoff > now && isLiveCandidate(fixture, kickoff)) {
          nextCheck = Math.min(nextCheck, kickoff);
        } else if (isLiveCandidate(fixture, now)) {
          nextCheck = Math.min(nextCheck, started + POLL_INTERVAL_MS);
        } else if (scores.has(fixture.id)) {
          nextCheck = now;
        }
      }
      if (Number.isFinite(nextCheck)) {
        timer = setTimeout(
          poll,
          Math.min(MAX_TIMER_MS, Math.max(0, nextCheck - now)),
        );
      }
    }

    function restart() {
      clearTimeout(timer);
      stopExpiry?.();
      active?.abort();
      // Clear running scores while the tab rechecks. Keep accepted full times.
      display(retainedFinals(Date.now()));
      diagnostics.resetMisses();
      void poll();
    }
    restart();
    document.addEventListener("visibilitychange", restart);
    window.addEventListener("online", restart);
    window.addEventListener("offline", restart);
    return () => {
      disposed = true;
      active?.abort();
      clearTimeout(timer);
      stopExpiry?.();
      document.removeEventListener("visibilitychange", restart);
      window.removeEventListener("online", restart);
      window.removeEventListener("offline", restart);
    };
  }, [fixtures, page, enabled]);

  return result?.fixtures === fixtures && result.enabled === enabled
    ? result.scores
    : emptyScores;
}
