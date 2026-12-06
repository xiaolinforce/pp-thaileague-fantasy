"use client";

import { useEffect, useState } from "react";
import { createLiveScoreDiagnostics, type LiveScorePage } from "./diagnostics";
import {
  isLiveCandidate,
  LIVE_MATCH_WINDOW_MS,
  LIVE_SCORE_TTL_MS,
  resolveLiveScore,
  type LiveScore,
  type ScoreObservation,
} from "./model";
import {
  readSportScore,
  readThscore,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";

const POLL_INTERVAL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_TIMER_MS = 2_147_483_647;
const emptyScores: ReadonlyMap<string, LiveScore> = new Map();

export function useLiveScores(
  fixtures: readonly ProviderFixture[],
  page: LiveScorePage,
) {
  const [result, setResult] = useState<{
    fixtures: readonly ProviderFixture[];
    scores: ReadonlyMap<string, LiveScore>;
  } | null>(null);

  useEffect(() => {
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
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ]);
      // Reserve four seconds of the round for the shared fallback.
      const primarySignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(8_000),
      ]);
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
          const sportScore: ProviderDiagnostic[] = [];
          const providers: {
            sportscore: ProviderDiagnostic[];
            thscore?: ProviderDiagnostic[];
          } = { sportscore: sportScore };
          const observations: ScoreObservation[] = [];
          let score: LiveScore | null = null;
          try {
            const primary = await readSportScore(
              fixture,
              primarySignal,
              sportScore,
            );
            if (primary) observations.push(primary);
            score = resolveLiveScore(
              fixture,
              observations,
              Date.now(),
              previous,
            );
          } catch {
            sportScore.push({ stage: "provider", reason: "unexpected-error" });
          }
          // A cached response may expire before the next scheduled poll.
          const expiresBeforeNextPoll =
            score &&
            score.phase !== "finished" &&
            score.observedAt + LIVE_SCORE_TTL_MS <= started + POLL_INTERVAL_MS;
          if (
            (!score || score === previous || expiresBeforeNextPoll) &&
            !signal.aborted
          ) {
            const fallback: ProviderDiagnostic[] = [];
            try {
              const backup = await readThscore(fixture, signal, fallback);
              if (backup) {
                observations.push(backup);
                score =
                  resolveLiveScore(
                    fixture,
                    [backup],
                    Date.now(),
                    score ?? previous,
                  ) ?? score;
              }
            } catch {
              fallback.push({ stage: "provider", reason: "unexpected-error" });
            }
            if (
              fallback.length ||
              observations.some((o) => o.source === "thscore")
            )
              providers.thscore = fallback;
          }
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
          return { fixture, observations, providers };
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
      if (next.size || scores.size) setResult({ fixtures, scores: next });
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
  }, [fixtures, page]);

  return result?.fixtures === fixtures ? result.scores : emptyScores;
}
