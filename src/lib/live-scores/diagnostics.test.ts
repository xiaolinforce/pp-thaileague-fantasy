import assert from "node:assert/strict";
import test from "node:test";
import { createLiveScoreDiagnostics } from "./diagnostics.ts";
import { fixtureKey, LIVE_MATCH_WINDOW_MS, type LiveScore } from "./model.ts";
import type { ProviderFixture } from "./providers.ts";

type Diagnostics = ReturnType<typeof createLiveScoreDiagnostics>;
type Poll = Parameters<Diagnostics["record"]>[0];

const firstKickoff = Date.parse("2026-12-05T12:00:00Z");
const minute = 60_000;
const day = 24 * 60 * minute;

function match(id: string, kickoff = firstKickoff, status = "scheduled") {
  return {
    id,
    status,
    kickoffAt: new Date(kickoff).toISOString(),
    organizerMatchId: "37775",
    homeName: "Unlogged home team",
    awayName: "Unlogged away team",
    competition: "Unlogged competition",
  } satisfies ProviderFixture;
}

function poll(
  fixture: ProviderFixture,
  finishedAt: number,
  changes?: Partial<Poll>,
): Poll {
  return {
    fixture,
    startedAt: finishedAt - 12_000,
    finishedAt,
    score: undefined,
    displayedScore: undefined,
    observations: [],
    providers: {
      sportscore: [{ stage: "match", reason: "timeout" }],
    },
    ...changes,
  };
}

test("reports consecutive misses after kickoff grace and keeps the preceding lookup reason", () => {
  const events: Record<string, unknown>[] = [];
  const warn = (message: string, attrs: Record<string, unknown>) => {
    assert.equal(message, "Live score unavailable");
    events.push(attrs);
  };
  const fixture = match("initial-misses");
  const tracker = createLiveScoreDiagnostics("/thai-football", warn);
  tracker.record(poll(fixture, firstKickoff + minute));
  tracker.record(poll(fixture, firstKickoff + 2 * minute));
  tracker.record(poll(fixture, firstKickoff + 3 * minute));
  tracker.record(
    poll(fixture, firstKickoff + 4 * minute, {
      providers: {
        sportscore: [
          { stage: "team-lookup", reason: "http-error", httpStatus: 503 },
        ],
        thscore: [{ stage: "match", reason: "match-mismatch" }],
      },
    }),
  );
  assert.equal(events.length, 0);

  tracker.record(
    poll(fixture, firstKickoff + 5 * minute, {
      providers: {
        sportscore: [{ stage: "team-lookup", reason: "discovery-backoff" }],
        thscore: [{ stage: "match", reason: "match-mismatch" }],
      },
    }),
  );
  assert.deepEqual(events, [
    {
      feature: "live-scores",
      issue: "score-missing",
      page: "/thai-football",
      fixture_id: fixture.id,
      fixture_status: "scheduled",
      organizer_match_id: "37775",
      kickoff_at: fixture.kickoffAt,
      elapsed_since_kickoff_ms: 5 * minute,
      poll_duration_ms: 12_000,
      consecutive_misses: 5,
      observation_count: 0,
      resolution: "no-observations",
      sportscore_result: "discovery-backoff",
      sportscore_details: "team-lookup:discovery-backoff",
      sportscore_previous_details: "team-lookup:http-error",
      sportscore_http_status: 503,
      thscore_result: "match-mismatch",
      thscore_details: "match:match-mismatch",
    },
  ]);

  const remounted = createLiveScoreDiagnostics("/fixtures", warn);
  for (let m = 6; m <= 9; m++) {
    tracker.record(poll(fixture, firstKickoff + m * minute));
    remounted.record(poll(fixture, firstKickoff + m * minute));
  }
  assert.equal(events.length, 1);
});

test("reports the loss of an accepted live score and describes unresolved observations", () => {
  const events: Record<string, unknown>[] = [];
  const kickoff = firstKickoff + day;
  const fixture = match("lost-score", kickoff, "live");
  const tracker = createLiveScoreDiagnostics("/fixtures", (_message, attrs) =>
    events.push(attrs),
  );
  const score: LiveScore = {
    fixtureKey: fixtureKey(fixture),
    source: "sportscore",
    sources: ["sportscore"],
    phaseSource: "sportscore",
    phase: "second-half",
    phaseObservedAt: kickoff + 2 * minute,
    observedAt: kickoff + 2 * minute,
    home: 1,
    away: 0,
    minute: 52,
  };
  tracker.record(poll(fixture, kickoff + 2 * minute, { score }));
  const finishedAt = kickoff + 4 * minute;
  tracker.record(
    poll(fixture, finishedAt, {
      displayedScore: score,
      providers: {
        sportscore: [{ stage: "match", reason: "timeout" }],
        thscore: [],
      },
      observations: [
        {
          ...score,
          source: "thscore",
          observedAt: finishedAt - 1_000,
        },
      ],
    }),
  );
  tracker.record(poll(fixture, finishedAt + minute, { displayedScore: score }));
  assert.equal(events.length, 1);
  assert.equal(events[0].issue, "score-disappeared");
  assert.equal(events[0].last_displayed_phase, "second-half");
  assert.equal(events[0].last_displayed_age_ms, 2 * minute);
  assert.equal(events[0].resolution, "observations-unresolved");
  assert.equal(events[0].thscore_result, "observation");
  assert.equal(events[0].thscore_observation_age_ms, 1_000);
});

test("omits a skipped fallback even if it failed on a previous poll", () => {
  const events: Record<string, unknown>[] = [];
  const kickoff = firstKickoff + day;
  const fixture = match("skipped-fallback", kickoff);
  const tracker = createLiveScoreDiagnostics("/fixtures", (_message, attrs) =>
    events.push(attrs),
  );
  tracker.record(
    poll(fixture, kickoff + 3 * minute, {
      providers: {
        sportscore: [{ stage: "match", reason: "timeout" }],
        thscore: [{ stage: "match", reason: "http-error", httpStatus: 503 }],
      },
    }),
  );
  tracker.record(poll(fixture, kickoff + 4 * minute));
  tracker.record(poll(fixture, kickoff + 5 * minute));
  assert.equal(events.length, 1);
  assert.equal(events[0].sportscore_result, "timeout");
  assert.ok(!Object.keys(events[0]).some((key) => key.startsWith("thscore_")));
});

test("ignores cancelled and expired fixtures and restarts the miss streak after visibility changes", () => {
  const kickoff = firstKickoff + 2 * day;
  const events: string[] = [];
  const tracker = createLiveScoreDiagnostics(
    "/thai-football",
    (_message, attrs) => events.push(String(attrs.fixture_id)),
  );
  const fixture = match("active", kickoff, "live");
  for (let m = 5; m <= 7; m++) {
    tracker.record(
      poll(match("cancelled", kickoff, "cancelled"), kickoff + m * minute),
    );
    tracker.record(
      poll(
        match("expired", kickoff),
        kickoff + LIVE_MATCH_WINDOW_MS + m * minute,
      ),
    );
  }
  tracker.record(poll(fixture, kickoff + minute));
  tracker.record(poll(fixture, kickoff + 2 * minute));
  tracker.resetMisses();
  tracker.record(poll(fixture, kickoff + 3 * minute));
  tracker.record(poll(fixture, kickoff + 4 * minute));
  assert.deepEqual(events, []);
  tracker.record(poll(fixture, kickoff + 5 * minute));
  assert.deepEqual(events, [fixture.id]);
});

test("bounds logs during a multi-match outage and lets the browser report again later", () => {
  const kickoff = firstKickoff + 3 * day;
  const events: string[] = [];
  const tracker = createLiveScoreDiagnostics(
    "/thai-football",
    (_message, attrs) => events.push(String(attrs.fixture_id)),
  );
  for (let f = 0; f < 12; f++) {
    const fixture = match(`outage-${f}`, kickoff);
    for (let m = 3; m <= 5; m++)
      tracker.record(poll(fixture, kickoff + m * minute));
  }
  assert.equal(events.length, 10);
  tracker.record(poll(match("outage-10", kickoff), kickoff + 10 * minute));
  assert.equal(events.length, 11);
  assert.equal(events.at(-1), "outage-10");
});
