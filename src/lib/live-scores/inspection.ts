import { read365Scores, readFlashscore } from "./extra-scores";
import { readFotMob, readSoccerVista } from "./extra-pages";
import { readHalaScore } from "./halascore";
import type { ProviderMatchEvidence } from "./inspection-evidence";
import {
  isLiveCandidate,
  LIVE_SCORE_TTL_MS,
  resolveLiveScore,
  type ScoreObservation,
} from "./model";
import {
  readSportScore,
  readThscore,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";
import { liveProviders, type LiveProvider } from "./sources";

const readers = {
  sportscore: readSportScore,
  thscore: readThscore,
  "365scores": read365Scores,
  flashscore: readFlashscore,
  fotmob: readFotMob,
  soccervista: readSoccerVista,
  halascore: readHalaScore,
} satisfies Record<LiveProvider, typeof readSportScore>;

export type ScoreCheckReason =
  | ProviderDiagnostic["reason"]
  | "disabled"
  | "missing-kickoff"
  | "team-mismatch"
  | "awaiting-kickoff"
  | "provider-scheduled"
  | "provider-postponed"
  | "provider-cancelled"
  | "score-reported"
  | "outside-live-window"
  | "score-rejected"
  | "unconfirmed-phase";

type CheckedScore = Pick<
  ScoreObservation,
  | "phase"
  | "home"
  | "away"
  | "homePens"
  | "awayPens"
  | "minute"
  | "stoppageMinute"
  | "observedAt"
>;

export type FeedCheck = {
  provider: LiveProvider;
  reason: ScoreCheckReason;
  match?: ProviderMatchEvidence;
  score?: CheckedScore;
  httpStatus?: number;
};

// Bound the returned text and remove markup before showing publisher names.
function displayName(name: string) {
  return name
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

async function inspectFeed(
  fixture: ProviderFixture,
  provider: LiveProvider,
  signal: AbortSignal,
): Promise<FeedCheck> {
  const diagnostics: ProviderDiagnostic[] = [];
  const candidates = new Map<string, ProviderMatchEvidence>();
  let match: ProviderMatchEvidence | undefined;
  let observation: ScoreObservation | null;
  try {
    observation = await readers[provider](
      fixture,
      signal,
      diagnostics,
      (evidence) => {
        const row = {
          ...evidence,
          home: displayName(evidence.home),
          away: displayName(evidence.away),
        };
        if (row.teamMismatch) {
          const key = JSON.stringify([
            row.home,
            row.away,
            row.homeId,
            row.awayId,
          ]);
          candidates.set(key, row);
        } else {
          match = row;
        }
      },
    );
  } catch {
    return {
      provider,
      reason: signal.aborted ? "timeout" : "unexpected-error",
    };
  }

  const now = Date.now();
  if (observation) {
    const {
      phase,
      home,
      away,
      homePens,
      awayPens,
      minute,
      stoppageMinute,
      observedAt,
    } = observation;
    const reason =
      phase !== "finished" && now - observedAt >= LIVE_SCORE_TTL_MS
        ? "stale-data"
        : !isLiveCandidate(fixture, now)
          ? "outside-live-window"
          : resolveLiveScore(fixture, [observation], now)
            ? "score-reported"
            : observation.scoreOnly
              ? "unconfirmed-phase"
              : "score-rejected";
    return {
      provider,
      reason,
      match,
      score: {
        phase,
        home,
        away,
        homePens,
        awayPens,
        minute,
        stoppageMinute,
        observedAt,
      },
    };
  }

  const last = diagnostics.at(-1);
  if (
    diagnostics.some(({ reason }) => reason === "ambiguous-match") ||
    (!match && candidates.size > 1)
  ) {
    return { provider, reason: "ambiguous-match" };
  }
  if (!match && candidates.size === 1) {
    return {
      provider,
      reason: "team-mismatch",
      match: candidates.values().next().value,
    };
  }
  if (last?.reason === "unsupported-competition") {
    return match
      ? { provider, reason: "unsupported-competition", match }
      : { provider, reason: "search-unavailable" };
  }
  if (match?.status) {
    return { provider, reason: `provider-${match.status}`, match };
  }
  if (
    match &&
    match.kickoffAt > now &&
    (!last ||
      last.reason === "no-playing-phase" ||
      last.reason === "invalid-score")
  ) {
    return { provider, reason: "awaiting-kickoff", match };
  }
  return {
    provider,
    reason:
      last?.reason ??
      (signal.aborted
        ? "timeout"
        : match
          ? "no-playing-phase"
          : "match-not-found"),
    httpStatus: last?.httpStatus,
    match,
  };
}

export async function inspectFixtureScores(
  fixture: ProviderFixture,
  enabled: readonly LiveProvider[],
) {
  const signal = AbortSignal.timeout(10_000);
  const feeds = await Promise.all(
    liveProviders.map(async (provider): Promise<FeedCheck> => {
      if (!enabled.includes(provider)) return { provider, reason: "disabled" };
      if (!Number.isFinite(Date.parse(fixture.kickoffAt ?? ""))) {
        return { provider, reason: "missing-kickoff" };
      }
      return inspectFeed(fixture, provider, signal);
    }),
  );
  const goals = new Set<string>();
  const penalties = new Set<string>();
  for (const { reason, score } of feeds) {
    if (reason !== "score-reported" || !score) continue;
    goals.add(`${score.home}-${score.away}`);
    if (score.homePens !== undefined && score.awayPens !== undefined)
      penalties.add(`${score.homePens}-${score.awayPens}`);
  }
  return {
    feeds,
    checkedAt: Date.now(),
    scoresDiffer: goals.size > 1 || penalties.size > 1,
  };
}
