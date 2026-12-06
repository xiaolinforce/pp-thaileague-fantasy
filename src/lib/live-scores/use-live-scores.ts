"use client";

import { useEffect, useState } from "react";
import { createLiveScoreDiagnostics, type LiveScorePage } from "./diagnostics";
import {
  isLiveCandidate,
  LIVE_MATCH_WINDOW_MS,
  LIVE_SCORE_TTL_MS,
  type LiveScore,
} from "./model";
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
    let scores = new Map<string, LiveScore>();
    let lastConfirmed = new Map<string, LiveScore>();
    let timer: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    let disposed = false;
    let displayCleared = false;
    const diagnostics = createLiveScoreDiagnostics(page);

    async function poll() {
      if (disposed || document.hidden || !navigator.onLine) return;
      const started = Date.now();
      const controller = new AbortController();
      active = controller;
      const readScore = createScorePoll(enabled, controller.signal, started);
      const candidates = fixtures.filter((fixture) =>
        isLiveCandidate(fixture, started),
      );
      const next = new Map<string, LiveScore>();
      const history = new Map<string, LiveScore>();
      const attempts = await Promise.all(
        candidates.map(async (fixture) => {
          const previous = lastConfirmed.get(fixture.id);
          if (previous?.phase === "finished") {
            next.set(fixture.id, previous);
            history.set(fixture.id, previous);
            return null;
          }
          const attempt = await readScore(fixture, previous);
          const { score } = attempt;
          if (score) {
            next.set(fixture.id, score);
            history.set(fixture.id, score);
          } else if (
            previous &&
            Date.now() - previous.observedAt < LIVE_SCORE_TTL_MS
          ) {
            // After a failed round, compare the next report with the last accepted score.
            history.set(fixture.id, previous);
          }
          return attempt;
        }),
      );
      if (disposed || controller.signal.aborted) return;
      if (!document.hidden && navigator.onLine) {
        const finishedAt = Date.now();
        for (const attempt of attempts) {
          if (!attempt) continue;
          diagnostics.record({
            ...attempt,
            score: next.get(attempt.fixture.id),
            displayedScore: displayCleared
              ? undefined
              : scores.get(attempt.fixture.id),
            startedAt: started,
            finishedAt,
          });
        }
      }
      if (next.size || scores.size)
        setResult({ fixtures, enabled, scores: next });
      scores = next;
      lastConfirmed = history;
      displayCleared = false;

      const now = Date.now();
      let nextCheck = Infinity;
      for (const fixture of fixtures) {
        if (!fixture.kickoffAt) continue;
        const kickoff = Date.parse(fixture.kickoffAt);
        if (kickoff > now && isLiveCandidate(fixture, kickoff)) {
          nextCheck = Math.min(nextCheck, kickoff);
        } else if (isLiveCandidate(fixture, now)) {
          const wake =
            scores.get(fixture.id)?.phase === "finished"
              ? kickoff + LIVE_MATCH_WINDOW_MS + 1
              : started + POLL_INTERVAL_MS;
          nextCheck = Math.min(nextCheck, wake);
        } else if (next.has(fixture.id)) {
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
      active?.abort();
      // Hide potentially expired scores until the foreground tab checks again.
      if (scores.size) {
        displayCleared = true;
        setResult(null);
      }
      diagnostics.resetMisses();
      void poll();
    }
    void poll();
    document.addEventListener("visibilitychange", restart);
    window.addEventListener("online", restart);
    window.addEventListener("offline", restart);
    return () => {
      disposed = true;
      active?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", restart);
      window.removeEventListener("online", restart);
      window.removeEventListener("offline", restart);
    };
  }, [fixtures, page, enabled]);

  return result?.fixtures === fixtures && result.enabled === enabled
    ? result.scores
    : emptyScores;
}
