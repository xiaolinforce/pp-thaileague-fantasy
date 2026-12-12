export type LiveFixture = {
  id: string;
  kickoffAt: string | null;
  status: string;
};

export type LivePhase =
  | "live"
  | "halftime"
  | "second-half"
  | "extra-time"
  | "extra-halftime"
  | "penalties"
  | "finished";

export type LiveMatchEvent = {
  id: string;
  kind: "goal" | "yellow-card" | "red-card";
  team: "home" | "away";
  minute?: string;
  player: string;
  detail?: "own-goal" | "penalty" | "second-yellow";
};

export type ScoreObservation = {
  source: string;
  phase: LivePhase;
  home: number;
  away: number;
  homePens?: number;
  awayPens?: number;
  minute?: number;
  stoppageMinute?: string;
  observedAt: number;
  corrected?: boolean;
  scoreOnly?: boolean;
  events?: readonly LiveMatchEvent[];
  eventsSource?: string;
};

export type LiveScore = ScoreObservation & {
  fixtureKey: string;
  sources: string[];
  phaseSource: string;
  phaseObservedAt: number;
};

export const LIVE_SCORE_TTL_MS = 120_000;
export const LIVE_MATCH_WINDOW_MS = 4 * 60 * 60_000;

// Final scores have a separate, kickoff-based retention window.
export function liveScoreExpiresAt(score: LiveScore) {
  return score.phase === "finished"
    ? Infinity
    : Math.min(score.observedAt, score.phaseObservedAt) + LIVE_SCORE_TTL_MS;
}

export function fixtureKey(fixture: LiveFixture) {
  return JSON.stringify([fixture.id, fixture.kickoffAt]);
}

export function isLiveCandidate(
  fixture: LiveFixture,
  now: number,
  windowMs = LIVE_MATCH_WINDOW_MS,
) {
  if (!fixture.kickoffAt || !["scheduled", "live"].includes(fixture.status)) {
    return false;
  }
  const elapsed = now - Date.parse(fixture.kickoffAt);
  return elapsed >= 0 && elapsed <= windowMs;
}

const phaseOrder: Record<LivePhase, number> = {
  live: 1,
  halftime: 2,
  "second-half": 3,
  "extra-time": 4,
  "extra-halftime": 5,
  penalties: 7,
  finished: 8,
};

const regulationDurationMs = 90 * 60_000;

function count(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function valid(score: ScoreObservation, kickoff: number, now: number) {
  return (
    !!score.source &&
    Object.hasOwn(phaseOrder, score.phase) &&
    count(score.home) &&
    count(score.away) &&
    (score.minute === undefined || count(score.minute)) &&
    ((score.homePens === undefined && score.awayPens === undefined) ||
      ((score.phase === "penalties" || score.phase === "finished") &&
        count(score.homePens) &&
        count(score.awayPens))) &&
    score.observedAt >= kickoff &&
    (score.phase !== "finished" ||
      score.observedAt - kickoff >= regulationDurationMs) &&
    score.observedAt <= now
  );
}

function sameScore(a: ScoreObservation, b: ScoreObservation) {
  return (
    a.home === b.home &&
    a.away === b.away &&
    a.homePens === b.homePens &&
    a.awayPens === b.awayPens
  );
}

function advancesScore(next: ScoreObservation, old: ScoreObservation) {
  return (
    next.home >= old.home &&
    next.away >= old.away &&
    (old.homePens === undefined || (next.homePens ?? -1) >= old.homePens) &&
    (old.awayPens === undefined || (next.awayPens ?? -1) >= old.awayPens)
  );
}

// When the provider only supplies a generic live state, an absent clock
// cannot establish that its match is behind another provider's match.
function compareClock(a: ScoreObservation, b: ScoreObservation) {
  if (a.scoreOnly || b.scoreOnly) return 0;
  if (a.phase !== b.phase) {
    // "live" covers either half. Stoppage time is not proof that the
    // second half has started.
    if (
      (a.phase === "live" || b.phase === "live") &&
      phaseOrder[a.phase] <= 3 &&
      phaseOrder[b.phase] <= 3
    )
      return 0;
    if (
      (a.phase === "extra-time" && b.phase === "extra-halftime") ||
      (b.phase === "extra-time" && a.phase === "extra-halftime")
    )
      return 0;
    return phaseOrder[a.phase] - phaseOrder[b.phase];
  }
  return a.minute !== undefined && b.minute !== undefined
    ? a.minute - b.minute
    : 0;
}

function selectReport(reports: ScoreObservation[]) {
  // A disputed full-time report must not stop polling an ongoing match.
  const ongoing = reports.filter((report) => report.phase !== "finished");
  const candidates = ongoing.length ? ongoing : reports;
  return candidates.reduce((best, next) => {
    const clock = compareClock(next, best);
    return clock > 0 || (clock === 0 && next.observedAt > best.observedAt)
      ? next
      : best;
  });
}

function canReplace(
  next: ScoreObservation,
  previous: LiveScore,
  supporters: ScoreObservation[],
) {
  if (previous.phase === "finished" && next.phase !== "finished") return false;
  if (previous.homePens !== undefined && next.homePens === undefined)
    return false;
  const clock = compareClock(next, previous);
  if (clock < 0 || next.observedAt < previous.observedAt) return false;
  if (sameScore(next, previous)) return true;
  if (next.observedAt === previous.observedAt) return false;
  if (advancesScore(next, previous)) return true;
  if (
    !advancesScore(previous, next) &&
    !next.corrected &&
    supporters.length === 1
  )
    return false;
  // A later correction can remove a goal, including after a VAR review.
  // A different provider repeating a lower score is not a correction.
  return (
    supporters.length > 1 ||
    supporters.some(
      (report) =>
        previous.sources.includes(report.source) &&
        report.observedAt > previous.observedAt &&
        (report.corrected ||
          compareClock(report, previous) > 0 ||
          (report.minute !== undefined &&
            report.minute === previous.minute &&
            report.phase === previous.phase)),
    )
  );
}

function leads(
  next: ScoreObservation,
  other: ScoreObservation,
  held: LiveScore | null,
  supporters: ScoreObservation[],
) {
  if (sameScore(next, other)) return true;
  if (next.phase === "finished" && other.phase !== "finished") return false;
  const clock = compareClock(next, other);
  if (advancesScore(next, other)) {
    if (clock > 0) return true;
    return (
      clock === 0 &&
      !!held &&
      sameScore(other, held) &&
      supporters.some(
        (report) =>
          held.sources.includes(report.source) &&
          report.observedAt > held.observedAt,
      )
    );
  }
  if (
    !held ||
    !advancesScore(other, next) ||
    !held.sources.includes(next.source) ||
    next.observedAt < held.observedAt
  )
    return false;
  if (!sameScore(other, held) && !sameScore(next, held)) return false;
  // An untimed feed can repeat its old score after a timed source has
  // retracted a goal. Compare the timed source to its own last report.
  if (
    other.scoreOnly &&
    next.source === held.phaseSource &&
    next.observedAt > held.phaseObservedAt &&
    compareClock(next, held) > 0
  )
    return true;
  return (
    clock > 0 ||
    (clock === 0 && !!next.corrected && next.observedAt > held.observedAt)
  );
}

export function resolveLiveScore(
  fixture: LiveFixture,
  observations: readonly ScoreObservation[],
  now: number,
  previous?: LiveScore | null,
): LiveScore | null {
  if (!isLiveCandidate(fixture, now)) return null;
  const key = fixtureKey(fixture);
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  const last = previous?.fixtureKey === key ? previous : null;
  const held =
    last &&
    now - Math.min(last.observedAt, last.phaseObservedAt) < LIVE_SCORE_TTL_MS
      ? last
      : null;
  const bySource = new Map<string, ScoreObservation>();
  for (const report of observations) {
    if (!valid(report, kickoff, now)) continue;
    // A finished match can keep the same publication time after a reload.
    const cachedFinal =
      report.phase === "finished" &&
      !report.scoreOnly &&
      observations.length === 1 &&
      (!last || report.observedAt >= last.observedAt);
    if (!cachedFinal && now - report.observedAt >= LIVE_SCORE_TTL_MS) continue;
    const old = bySource.get(report.source);
    if (!old || report.observedAt > old.observedAt)
      bySource.set(report.source, report);
  }
  const latest = [...bySource.values()];
  const activePhases = latest.filter(
    (report) => !report.scoreOnly && report.phase !== "finished",
  );
  const lastPhase =
    held && held.phase !== "finished"
      ? {
          phase: held.phase,
          source: held.phaseSource,
          observedAt: held.phaseObservedAt,
        }
      : null;
  const phaseEvidence = activePhases.length
    ? selectReport(activePhases)
    : lastPhase;
  const finalReport = latest.find(
    (report) => !report.scoreOnly && report.phase === "finished",
  );
  const reports = latest.filter(
    (report) =>
      !report.scoreOnly ||
      (!!finalReport && report.source !== finalReport.source) ||
      (phaseEvidence &&
        phaseEvidence.source !== report.source &&
        (activePhases.length ||
          held?.sources.includes(report.source) ||
          (held && sameScore(report, held)))),
  );
  if (!reports.length) return null;

  const groups: ScoreObservation[][] = [];
  for (const report of reports) {
    const group = groups.find(([other]) => sameScore(report, other));
    if (group) group.push(report);
    else groups.push([report]);
  }
  let winner = groups.find((group) => group.length > reports.length / 2);
  if (!winner) {
    // One feed may publish the goal before another. Require compatible team
    // scores and evidence of progress, not the order the requests completed.
    winner = groups.find((group) => {
      const next = selectReport(group);
      return reports.every((other) => leads(next, other, held, group));
    });
  }
  if (!winner) return held;
  const phaseReports = winner.filter((report) => !report.scoreOnly);
  if (finalReport && !phaseReports.length) return held;
  const selected = selectReport(phaseReports.length ? phaseReports : winner);
  if (held && !canReplace(selected, held, winner)) return held;
  const phase = selected.scoreOnly ? phaseEvidence : selected;
  if (!phase) return held;
  return {
    ...selected,
    scoreOnly: false,
    phase: phase.phase,
    minute: selected.scoreOnly ? undefined : selected.minute,
    phaseSource: phase.source,
    phaseObservedAt: phase.observedAt,
    fixtureKey: key,
    sources: winner.map((report) => report.source),
  };
}
