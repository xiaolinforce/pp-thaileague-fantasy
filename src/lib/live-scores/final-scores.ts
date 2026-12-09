import {
  fixtureKey,
  isLiveCandidate,
  resolveLiveScore,
  type LiveScore,
  type ScoreObservation,
} from "./model";
import { isUndecidedCupFinal, type ProviderFixture } from "./providers";
import type { LiveProvider } from "./sources";

export const FINAL_SCORE_RETENTION_MS = 48 * 60 * 60_000;
const storageKey = "pp-fantasy:final-scores:v1";
const maxEntries = 128;
type ScoreStorage = Pick<Storage, "getItem" | "setItem">;

function readReports(storage: ScoreStorage): Record<string, ScoreObservation> {
  const raw = storage.getItem(storageKey);
  if (!raw || raw.length > 64_000) return {};
  try {
    const reports = JSON.parse(raw);
    return reports && typeof reports === "object" && !Array.isArray(reports)
      ? reports
      : {};
  } catch {
    return {};
  }
}

export function restoreFinalScores(
  fixtures: readonly ProviderFixture[],
  enabled: readonly LiveProvider[],
  now: number,
  storage?: ScoreStorage,
) {
  const scores = new Map<string, LiveScore>();
  try {
    const reports = readReports(storage ?? window.localStorage);
    for (const fixture of fixtures) {
      if (!isLiveCandidate(fixture, now, FINAL_SCORE_RETENTION_MS)) continue;
      const report = reports[fixtureKey(fixture)];
      if (
        report?.phase !== "finished" ||
        report.scoreOnly ||
        typeof report.observedAt !== "number" ||
        report.observedAt > now ||
        isUndecidedCupFinal(fixture, report) ||
        !enabled.some((source) => source === report.source)
      )
        continue;
      // Validate the report against the lookup window in which it was accepted.
      const score = resolveLiveScore(fixture, [report], report.observedAt);
      if (score) scores.set(fixture.id, score);
    }
  } catch {
    // Storage can be blocked. Keep using scores fetched for this page.
  }
  return scores;
}

export function rememberFinalScores(
  finals: readonly LiveScore[],
  now: number,
  storage?: ScoreStorage,
) {
  if (!finals.length) return;
  try {
    const target = storage ?? window.localStorage;
    const reports = readReports(target);
    for (const score of finals) {
      if (score.phase !== "finished") continue;
      if (reports[score.fixtureKey]?.observedAt > score.observedAt) continue;
      reports[score.fixtureKey] = {
        source: score.phaseSource,
        phase: "finished",
        observedAt: score.phaseObservedAt,
        home: score.home,
        away: score.away,
        homePens: score.homePens,
        awayPens: score.awayPens,
      };
    }
    const recent = Object.entries(reports)
      .filter(([, report]) => {
        const age = now - report?.observedAt;
        return (
          report?.phase === "finished" &&
          age >= 0 &&
          age <= FINAL_SCORE_RETENTION_MS
        );
      })
      .sort(([, a], [, b]) => b.observedAt - a.observedAt)
      .slice(0, maxEntries);
    target.setItem(storageKey, JSON.stringify(Object.fromEntries(recent)));
  } catch {
    // Quota and storage policy failures leave the in-memory result usable.
  }
}
