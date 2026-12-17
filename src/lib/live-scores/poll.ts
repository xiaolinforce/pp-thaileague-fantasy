import {
  liveScoreExpiresAt,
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
import { withRequestTimeout } from "./request-signal";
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
  halascore: async (fixture, signal, diagnostics) =>
    (await import("./halascore-client")).readHalaScoreSnapshot(
      fixture,
      signal,
      diagnostics,
    ),
};

export const POLL_INTERVAL_MS = 30_000;
const budget = 12_000;

function advancesCupShootout(
  previous: ScoreObservation,
  next: ScoreObservation,
) {
  return (
    previous.phase === "penalties" &&
    (next.phase === "penalties" || next.phase === "finished") &&
    previous.home === next.home &&
    previous.away === next.away &&
    previous.homePens !== undefined &&
    previous.awayPens !== undefined &&
    next.homePens !== undefined &&
    next.awayPens !== undefined &&
    next.homePens >= previous.homePens &&
    next.awayPens >= previous.awayPens &&
    (next.phase === "finished" ||
      next.homePens > previous.homePens ||
      next.awayPens > previous.awayPens)
  );
}

// Share each provider's signal across matches so a common URL is fetched once.
export function createScorePoll(
  enabled: readonly LiveProvider[],
  signal: AbortSignal,
  started: number,
) {
  const deadline = withRequestTimeout(signal, budget);
  const thscoreEnabled = enabled.includes("thscore");
  const fotMobEnabled = enabled.includes("fotmob");
  const flashscoreEnabled = enabled.includes("flashscore");
  const steps = enabled.map((provider, index) => {
    const remaining = enabled.length - index - 1;
    const timeout =
      budget - remaining * Math.min(4000, Math.floor(budget / enabled.length));
    const request = remaining
      ? withRequestTimeout(deadline, timeout)
      : deadline;
    return { provider, request };
  });
  return async (fixture: ProviderFixture, previous?: LiveScore) => {
    const providers: Partial<Record<LiveProvider, ProviderDiagnostic[]>> = {};
    const observations: ScoreObservation[] = [];
    let score: LiveScore | null = null;
    let lateCupReport: ScoreObservation | undefined;
    for (const { provider, request } of steps) {
      if (deadline.aborted || (lateCupReport && provider !== "thscore")) break;
      const details: ProviderDiagnostic[] = [];
      try {
        const report = await readers[provider](fixture, request, details);
        if (lateCupReport) {
          if (details.length || report) providers[provider] = details;
          if (report) {
            observations.push(report);
            if (
              lateCupReport.phase === "finished" &&
              report.phase !== "finished"
            ) {
              const live = resolveLiveScore(
                fixture,
                [report],
                Date.now(),
                previous,
              );
              if (live && live.phase !== "finished") score = live;
              break;
            }
            const advancingShootout = advancesCupShootout(
              lateCupReport,
              report,
            );
            if (
              advancingShootout ||
              (report.phase === "penalties" &&
                lateCupReport.phase !== "penalties") ||
              (report.phase === "extra-time" &&
                lateCupReport.phase === "second-half")
            ) {
              const advanced = resolveLiveScore(
                fixture,
                advancingShootout ? [report] : [lateCupReport, report],
                Date.now(),
                previous,
              );
              if (advanced?.phase === report.phase) score = advanced;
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
            liveScoreExpiresAt(score) > started + POLL_INTERVAL_MS)
        ) {
          if (
            thscoreEnabled &&
            provider === "sportscore" &&
            (score.phase === "finished" ||
              (score.phase === "second-half" &&
                ((score.minute ?? 0) >= 90 ||
                  score.stoppageMinute?.startsWith("90+"))) ||
              (score.phase === "extra-time" &&
                (score.minute === undefined ||
                  score.minute >= 120 ||
                  score.stoppageMinute?.startsWith("120+"))) ||
              score.phase === "penalties") &&
            competitionSlug(fixture) === "thai-league-cup"
          ) {
            // Check the other Cup feed when SportScore may be ahead or behind on phase.
            lateCupReport = report;
            continue;
          }
          break;
        }
      } catch {
        details.push({ stage: "provider", reason: "unexpected-error" });
        providers[provider] = details;
      }
    }
    if (
      flashscoreEnabled &&
      !deadline.aborted &&
      score?.phase === "penalties" &&
      competitionSlug(fixture) === "thai-league-cup"
    ) {
      try {
        const { readFlashscoreCupShootout } = await import("./extra-scores");
        const shootout = await readFlashscoreCupShootout(
          fixture,
          score,
          withRequestTimeout(deadline, 2500),
        );
        if (shootout && advancesCupShootout(score, { ...score, ...shootout })) {
          score = {
            ...score,
            ...shootout,
            sources: [...new Set([...score.sources, "flashscore"])],
          };
        }
      } catch {
        // A supplemental tally must not prevent the verified score from appearing.
      }
    }
    if (
      fotMobEnabled &&
      !deadline.aborted &&
      score?.phase === "extra-time" &&
      score.minute === undefined &&
      !score.stoppageMinute &&
      competitionSlug(fixture) === "thai-league-cup"
    ) {
      try {
        const { readFotMobCupClock } = await import("./extra-pages");
        const clock = await readFotMobCupClock(
          fixture,
          score,
          withRequestTimeout(deadline, 2000),
        );
        if (clock) score = { ...score, ...clock };
      } catch {
        // A supplemental clock must not prevent the verified score from appearing.
      }
    }
    // A fallback request can outlast the score accepted earlier in this round.
    return {
      fixture,
      observations,
      providers,
      score:
        score && liveScoreExpiresAt(score) > Date.now() ? score : undefined,
    };
  };
}
