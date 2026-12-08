import {
  LIVE_SCORE_TTL_MS,
  resolveLiveScore,
  type LiveScore,
  type ScoreObservation,
} from "./model";
import {
  competitionSlug,
  readSportScore,
  readThscore,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";
import type { LiveProvider } from "./sources";

const readers: Record<LiveProvider, typeof readSportScore> = {
  sportscore: readSportScore,
  thscore: readThscore,
  "365scores": async (...args) =>
    (await import("./extra-scores")).read365Scores(...args),
  flashscore: async (...args) =>
    (await import("./extra-scores")).readFlashscore(...args),
  fotmob: async (...args) =>
    (await import("./extra-pages")).readFotMob(...args),
  soccervista: async (...args) =>
    (await import("./extra-pages")).readSoccerVista(...args),
};

export const POLL_INTERVAL_MS = 30_000;
const budget = 12_000;

// Share each provider's signal across matches so a common URL is fetched once.
export function createScorePoll(
  enabled: readonly LiveProvider[],
  signal: AbortSignal,
  started: number,
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(budget)]);
  const thscoreEnabled = enabled.includes("thscore");
  const steps = enabled.map((provider, index) => {
    const remaining = enabled.length - index - 1;
    const timeout =
      budget - remaining * Math.min(4000, Math.floor(budget / enabled.length));
    const request = remaining
      ? AbortSignal.any([deadline, AbortSignal.timeout(timeout)])
      : deadline;
    return { provider, request };
  });
  return async (fixture: ProviderFixture, previous?: LiveScore) => {
    const providers: Partial<Record<LiveProvider, ProviderDiagnostic[]>> = {};
    const observations: ScoreObservation[] = [];
    let score: LiveScore | null = null;
    let regulationReport: ScoreObservation | undefined;
    for (const { provider, request } of steps) {
      if (deadline.aborted || (regulationReport && provider !== "thscore"))
        break;
      const details: ProviderDiagnostic[] = [];
      try {
        const report = await readers[provider](fixture, request, details);
        if (regulationReport) {
          if (details.length || report) providers[provider] = details;
          if (report) {
            observations.push(report);
            if (report.phase === "extra-time") {
              const advanced = resolveLiveScore(
                fixture,
                [regulationReport, report],
                Date.now(),
                previous,
              );
              if (advanced?.phase === "extra-time") score = advanced;
            }
          }
          break;
        }
        if (!report && !details.length) continue;
        providers[provider] = details;
        if (!report) continue;
        observations.push(report);
        const baseline: LiveScore | undefined = score ?? previous;
        const accepted = resolveLiveScore(
          fixture,
          [report],
          Date.now(),
          baseline,
        );
        if (!accepted) continue;
        score = accepted;
        if (
          score.phase === "finished" ||
          (score !== baseline &&
            score.observedAt + LIVE_SCORE_TTL_MS > started + POLL_INTERVAL_MS)
        ) {
          if (
            thscoreEnabled &&
            provider === "sportscore" &&
            score.phase === "second-half" &&
            ((score.minute ?? 0) >= 90 ||
              score.stoppageMinute?.startsWith("90+")) &&
            competitionSlug(fixture) === "thai-league-cup"
          ) {
            // SportScore can retain the regulation clock after extra time begins.
            regulationReport = report;
            continue;
          }
          break;
        }
      } catch {
        details.push({ stage: "provider", reason: "unexpected-error" });
        providers[provider] = details;
      }
    }
    return { fixture, observations, providers, score: score ?? undefined };
  };
}
