"use client";

import { useEffect, useState } from "react";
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
  readThaiLeague,
  type ProviderFixture,
} from "./providers";

const POLL_INTERVAL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_TIMER_MS = 2_147_483_647;
const emptyScores: ReadonlyMap<string, LiveScore> = new Map();

export function useLiveScores(fixtures: readonly ProviderFixture[]) {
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

    async function poll() {
      if (disposed || document.hidden || !navigator.onLine) return;
      const started = Date.now();
      const controller = new AbortController();
      active = controller;
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ]);
      const candidates = fixtures.filter((fixture) =>
        isLiveCandidate(fixture, started),
      );
      const next = new Map<string, LiveScore>();
      const history = new Map<string, LiveScore>();
      await Promise.all(
        candidates.map(async (fixture) => {
          const previous = lastConfirmed.get(fixture.id);
          if (previous?.phase === "finished") {
            next.set(fixture.id, previous);
            history.set(fixture.id, previous);
            return;
          }
          const responses = await Promise.allSettled([
            readSportScore(fixture, signal),
            readThaiLeague(fixture, signal),
          ]);
          const observations: ScoreObservation[] = [];
          for (const response of responses) {
            if (response.status === "fulfilled" && response.value) {
              observations.push(response.value);
            }
          }
          const score = resolveLiveScore(
            fixture,
            observations,
            Date.now(),
            previous,
          );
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
        }),
      );
      if (disposed || controller.signal.aborted) return;
      if (next.size || scores.size) setResult({ fixtures, scores: next });
      scores = next;
      lastConfirmed = history;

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
      if (scores.size) setResult(null);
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
  }, [fixtures]);

  return result?.fixtures === fixtures ? result.scores : emptyScores;
}
