import { logger } from "@sentry/nextjs";
import {
  fixtureKey,
  isLiveCandidate,
  LIVE_MATCH_WINDOW_MS,
  type LiveScore,
  type ScoreObservation,
} from "./model";
import type { ProviderDiagnostic, ProviderFixture } from "./providers";
import {
  liveProviders as providers,
  type LiveProvider as Provider,
} from "./sources";

export type LiveScorePage = "/" | "/fixtures" | "/thai-football";

type ProviderResults = Partial<Record<Provider, ProviderDiagnostic[]>>;
type Poll = {
  fixture: ProviderFixture;
  score: LiveScore | undefined;
  observations: readonly ScoreObservation[];
  providers: ProviderResults;
  startedAt: number;
  finishedAt: number;
};

const kickoffGraceMs = 5 * 60_000;
const minimumMisses = 3;
const reportWindowMs = 5 * 60_000;
const maxReportsPerWindow = 10;
const reported = new Map<string, number>();

function claimReport(key: string, now: number) {
  let recentReports = 0;
  for (const [reportedKey, reportedAt] of reported) {
    if (now - reportedAt >= LIVE_MATCH_WINDOW_MS) reported.delete(reportedKey);
    else if (now - reportedAt < reportWindowMs) recentReports++;
  }
  if (reported.has(key) || recentReports >= maxReportsPerWindow) return false;
  reported.set(key, now);
  return true;
}

type LogAttributes = Record<string, string | number | boolean>;
type FixtureProgress = {
  misses: number;
  sawScore: boolean;
  lastDisplayed?: Pick<LiveScore, "phase" | "observedAt">;
  last: ProviderResults;
};

function providerAttributes(
  name: Provider,
  current: readonly ProviderDiagnostic[],
  last: readonly ProviderDiagnostic[] | undefined,
  observations: readonly ScoreObservation[],
  now: number,
): LogAttributes {
  const observation = observations.find(({ source }) => source === name);
  const attributes: LogAttributes = {
    [`${name}_result`]: observation
      ? "observation"
      : (current.at(-1)?.reason ?? "no-observation"),
  };
  const reasons = (results: readonly ProviderDiagnostic[]) =>
    [...new Set(results.map(({ stage, reason }) => `${stage}:${reason}`))].join(
      ",",
    );
  if (current.length) attributes[`${name}_details`] = reasons(current);
  if (last?.length && reasons(last) !== reasons(current))
    attributes[`${name}_previous_details`] = reasons(last);
  const httpStatus =
    current.findLast(({ httpStatus }) => httpStatus)?.httpStatus ??
    last?.findLast(({ httpStatus }) => httpStatus)?.httpStatus;
  if (httpStatus !== undefined) attributes[`${name}_http_status`] = httpStatus;
  if (observation) {
    attributes[`${name}_phase`] = observation.phase;
    attributes[`${name}_observation_age_ms`] = now - observation.observedAt;
    attributes[`${name}_score_only`] = observation.scoreOnly === true;
    attributes[`${name}_score`] = `${observation.home}-${observation.away}`;
    if (observation.minute !== undefined)
      attributes[`${name}_minute`] = observation.minute;
  }
  return attributes;
}

export function createLiveScoreDiagnostics(
  page: LiveScorePage,
  warn: (message: string, attributes: LogAttributes) => void = logger.warn,
) {
  const progress = new Map<string, FixtureProgress>();

  return {
    resetMisses() {
      for (const state of progress.values()) {
        state.misses = 0;
        state.lastDisplayed = undefined;
        state.last = {};
      }
    },
    record(poll: Poll) {
      const { fixture, score, observations, finishedAt } = poll;
      if (!isLiveCandidate(fixture, finishedAt)) return;
      const key = fixtureKey(fixture);
      const state: FixtureProgress = progress.get(key) ?? {
        misses: 0,
        sawScore: false,
        last: {},
      };
      progress.set(key, state);
      // The UI can expire a running score before the next poll finishes.
      // Compare consecutive visible polls without keeping the overlay alive.
      const displayedScore = state.lastDisplayed;
      state.lastDisplayed =
        score && score.phase !== "finished"
          ? { phase: score.phase, observedAt: score.observedAt }
          : undefined;
      if (score) {
        state.sawScore = true;
        state.misses = 0;
        state.last = {};
        return;
      }

      state.misses++;
      const last = { ...state.last };
      for (const provider of providers) {
        const current = poll.providers[provider];
        if (current?.some(({ reason }) => reason !== "discovery-backoff"))
          state.last[provider] = current;
      }
      const elapsed = finishedAt - Date.parse(fixture.kickoffAt ?? "");
      const missing =
        !state.sawScore &&
        state.misses >= minimumMisses &&
        (fixture.status === "live" || elapsed >= kickoffGraceMs);
      if (!displayedScore && !missing) return;
      const issue = displayedScore ? "score-disappeared" : "score-missing";
      if (!claimReport(`${key}:${issue}`, finishedAt)) return;

      const attributes: LogAttributes = {
        feature: "live-scores",
        issue,
        page,
        fixture_id: fixture.id,
        fixture_status: fixture.status,
        kickoff_at: fixture.kickoffAt ?? "",
        elapsed_since_kickoff_ms: elapsed,
        poll_duration_ms: finishedAt - poll.startedAt,
        consecutive_misses: state.misses,
        observation_count: observations.length,
        resolution: observations.length
          ? "observations-unresolved"
          : "no-observations",
      };
      if (
        fixture.organizerMatchId &&
        /^[1-9]\d*$/.test(fixture.organizerMatchId)
      )
        attributes.organizer_match_id = fixture.organizerMatchId;
      if (displayedScore) {
        attributes.last_displayed_phase = displayedScore.phase;
        attributes.last_displayed_age_ms =
          finishedAt - displayedScore.observedAt;
      }
      for (const provider of providers) {
        const current = poll.providers[provider];
        if (!current) continue;
        Object.assign(
          attributes,
          providerAttributes(
            provider,
            current,
            last[provider],
            observations,
            finishedAt,
          ),
        );
      }
      try {
        warn("Live score unavailable", attributes);
      } catch {
        // A logging failure must not interrupt the calendar's polling.
      }
    },
  };
}
