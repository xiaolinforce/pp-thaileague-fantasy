import assert from "node:assert/strict";
import test from "node:test";
import { watchScoreExpiry } from "./display.ts";
import {
  isLiveCandidate,
  LIVE_MATCH_WINDOW_MS,
  LIVE_SCORE_TTL_MS,
  resolveLiveScore,
  type ScoreObservation,
} from "./model.ts";

const kickoff = Date.parse("2026-12-05T11:00:00Z");
const now = kickoff + 70 * 60_000;
const fixture = {
  id: "match",
  kickoffAt: new Date(kickoff).toISOString(),
  status: "scheduled",
};
function score(
  source: string,
  overrides: Partial<ScoreObservation> = {},
): ScoreObservation {
  return {
    source,
    phase: "second-half",
    home: 1,
    away: 0,
    observedAt: now,
    minute: 63,
    ...overrides,
  };
}

test("display expires score and phase evidence between polls while preserving full time", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now });
  const live = resolveLiveScore(fixture, [score("a")], now);
  assert.ok(live);
  const stale = now - LIVE_SCORE_TTL_MS;
  const displays: string[][] = [];
  const stop = watchScoreExpiry(
    new Map([
      ["slow sibling", { ...live, observedAt: stale }],
      ["phase", { ...live, phaseObservedAt: stale + 100 }],
      ["score", { ...live, observedAt: stale + 200 }],
      ["final", { ...live, phase: "finished" as const, observedAt: stale }],
    ]),
    (visible) => displays.push([...visible.keys()]),
  );
  assert.deepEqual(displays, [["phase", "score", "final"]]);
  t.mock.timers.tick(100);
  assert.deepEqual(displays.at(-1), ["score", "final"]);
  t.mock.timers.tick(100);
  assert.deepEqual(displays.at(-1), ["final"]);
  stop();
  const cancel = watchScoreExpiry(new Map([["running", live]]), (visible) =>
    displays.push([...visible.keys()]),
  );
  cancel();
  t.mock.timers.tick(LIVE_SCORE_TTL_MS);
  assert.deepEqual(displays.at(-1), ["running"]);
});

test("only confirmed kickoffs in the current match window are candidates", () => {
  assert.equal(isLiveCandidate(fixture, kickoff - 1), false);
  assert.equal(isLiveCandidate(fixture, kickoff), true);
  assert.equal(
    isLiveCandidate(fixture, kickoff + LIVE_MATCH_WINDOW_MS + 1),
    false,
  );
  for (const status of ["finished", "postponed", "cancelled", "time_tbc"]) {
    assert.equal(isLiveCandidate({ ...fixture, status }, now), false);
  }
  for (const kickoffAt of [null, "invalid"]) {
    assert.equal(isLiveCandidate({ ...fixture, kickoffAt }, now), false);
  }
});

test("independent agreement includes a real goalless match and rejects malformed or expired evidence", () => {
  const a = score("a", { home: 0 });
  const b = score("b", { home: 0 });
  assert.deepEqual(resolveLiveScore(fixture, [a, b], now)?.sources, ["a", "b"]);
  for (const update of [
    { home: -1 },
    { home: 0.5 },
    { observedAt: now + 1 },
    { observedAt: now - LIVE_SCORE_TTL_MS },
    { homePens: 1 },
    { minute: -1 },
  ]) {
    assert.equal(resolveLiveScore(fixture, [{ ...a, ...update }], now), null);
  }
});

test("incompatible sources hold only the original evidence and disappear at expiry", () => {
  const a = score("a", { home: 0 });
  const b = score("b", { home: 0 });
  const previous = resolveLiveScore(fixture, [a, b], now)!;
  const conflict = (time: number) => [
    score("a", { observedAt: time }),
    score("b", { home: 0, away: 1, observedAt: time }),
  ];
  assert.equal(resolveLiveScore(fixture, conflict(now), now), null);
  assert.equal(
    resolveLiveScore(fixture, conflict(now + 30_000), now + 30_000, previous),
    previous,
  );
  const expired = now + LIVE_SCORE_TTL_MS;
  assert.equal(
    resolveLiveScore(fixture, conflict(expired), expired, previous),
    null,
  );
  assert.equal(resolveLiveScore(fixture, [], now + 1, previous), null);
});

test("a source can advance from a shared baseline while the other still reports the old score", () => {
  const baseline = [score("a", { home: 0 }), score("b", { home: 0 })];
  const previous = resolveLiveScore(fixture, baseline, now)!;
  const latest = score("b", { observedAt: now + 30_000 });
  assert.equal(
    resolveLiveScore(fixture, [baseline[0], latest], now + 30_000, previous)
      ?.home,
    1,
  );
  assert.equal(
    resolveLiveScore(fixture, [latest, baseline[0]], now + 30_000)?.home,
    undefined,
  );
});

test("a sourced VAR reversal overrides an older competing clock without restoring the cancelled goal", () => {
  const old = score("SportScore", { home: 2 });
  const lagging = score("other", { home: 2 });
  const previous = resolveLiveScore(fixture, [old, lagging], now)!;
  const update = score("SportScore", { minute: 65, observedAt: now + 30_000 });
  const corrected = resolveLiveScore(
    fixture,
    [lagging, update],
    now + 30_000,
    previous,
  )!;
  assert.equal(corrected.home, 1);
  const next = { ...update, minute: 66, observedAt: now + 60_000 };
  assert.equal(
    resolveLiveScore(fixture, [next, lagging], now + 60_000, corrected)?.home,
    1,
  );
  assert.equal(
    resolveLiveScore(fixture, [lagging], now + 60_000, corrected)?.home,
    1,
  );
  const withinMinute = { ...old, home: 1, observedAt: now + 1 };
  assert.equal(
    resolveLiveScore(fixture, [withinMinute], now + 1, previous)?.home,
    1,
  );
});

test("a fresh source without history cannot lower the score on its own", () => {
  const previous = resolveLiveScore(fixture, [score("a", { home: 2 })], now)!;
  const b = score("b", { minute: 65, observedAt: now + 30_000 });
  assert.equal(
    resolveLiveScore(fixture, [b], now + 30_000, previous),
    previous,
  );
  assert.equal(
    resolveLiveScore(
      fixture,
      [b, { ...b, source: "c" }],
      now + 30_000,
      previous,
    )?.home,
    1,
  );
});

test("Thai League repeating its untimed score cannot reverse SportScore's later VAR correction", () => {
  const timed = (home: number, minute: number, observedAt: number) =>
    score("SportScore", { home, minute, observedAt });
  const organizer = (home: number, observedAt: number) =>
    score("Thai League", {
      phase: "live",
      home,
      minute: undefined,
      scoreOnly: true,
      observedAt,
    });
  let previous = resolveLiveScore(
    fixture,
    [timed(1, 60, now), organizer(1, now)],
    now,
  )!;
  const goal = now + 30_000;
  previous = resolveLiveScore(
    fixture,
    [organizer(2, goal), timed(2, 63, goal)],
    goal,
    previous,
  )!;
  assert.equal(previous.home, 2);
  const correction = goal + 30_000;
  const dispute = resolveLiveScore(
    fixture,
    [organizer(2, correction), { ...timed(1, 65, correction), away: 1 }],
    correction,
    previous,
  );
  assert.equal(dispute, previous);
  previous = resolveLiveScore(
    fixture,
    [organizer(2, correction), timed(1, 65, correction)],
    correction,
    previous,
  )!;
  assert.equal(previous.home, 1);
  const next = correction + 30_000;
  previous = resolveLiveScore(
    fixture,
    [organizer(2, next), timed(1, 66, next)],
    next,
    previous,
  )!;
  assert.equal(previous.home, 1);
  assert.equal(previous.minute, 66);
  assert.equal(
    resolveLiveScore(
      fixture,
      [organizer(2, next + 30_000)],
      next + 30_000,
      previous,
    ),
    null,
  );
});

test("a score-only feed needs an independent active phase and cannot keep that phase alive", () => {
  const a = score("SportScore", { phase: "second-half" });
  const b = score("Thai League", {
    phase: "live",
    minute: undefined,
    scoreOnly: true,
  });
  assert.equal(resolveLiveScore(fixture, [b], now), null);
  const previous = resolveLiveScore(fixture, [a, b], now)!;
  const goal = { ...b, home: 2, observedAt: now + 30_000 };
  const advanced = resolveLiveScore(
    fixture,
    [goal, a],
    goal.observedAt,
    previous,
  )!;
  assert.equal(advanced.home, 2);
  assert.equal(advanced.phase, "second-half");
  assert.equal(advanced.phaseSource, "SportScore");
  assert.equal(advanced.phaseObservedAt, now);
  const later = { ...goal, observedAt: now + LIVE_SCORE_TTL_MS };
  assert.equal(
    resolveLiveScore(fixture, [later], later.observedAt, advanced),
    null,
  );
});

test("a disputed finish remains in play, then a shootout finish preserves the two scores", () => {
  const now = kickoff + 145 * 60_000;
  const pens = score("a", {
    phase: "penalties",
    home: 2,
    away: 2,
    homePens: 5,
    awayPens: 4,
    observedAt: now,
  });
  const fullTime = { ...pens, phase: "finished" as const, source: "b" };
  const previous = resolveLiveScore(fixture, [pens, fullTime], now)!;
  assert.equal(previous.phase, "penalties");
  const final = resolveLiveScore(fixture, [fullTime], now, previous)!;
  assert.deepEqual(
    [final.phase, final.home, final.away, final.homePens, final.awayPens],
    ["finished", 2, 2, 5, 4],
  );
  assert.equal(resolveLiveScore(fixture, [pens], now, final), final);
  assert.equal(
    resolveLiveScore({ ...fixture, status: "finished" }, [pens], now, final),
    null,
  );
});

test("rescheduling invalidates the old fixture's held score", () => {
  const previous = resolveLiveScore(fixture, [score("a", { home: 2 })], now)!;
  const moved = {
    ...fixture,
    kickoffAt: new Date(kickoff + 2 * 60_000).toISOString(),
  };
  assert.equal(resolveLiveScore(moved, [score("b")], now, previous)?.home, 1);
});

test("reopening a calendar accepts a cached final only within its match window and without newer evidence", () => {
  const final = score("a", {
    phase: "finished",
    observedAt: kickoff + 110 * 60_000,
  });
  const reopened = kickoff + 140 * 60_000;
  const fresh = score("b", { home: 2, observedAt: reopened });
  const previous = resolveLiveScore(fixture, [fresh], reopened);
  assert.equal(resolveLiveScore(fixture, [final], reopened)?.phase, "finished");
  assert.equal(resolveLiveScore(fixture, [final, fresh], reopened)?.home, 2);
  assert.equal(resolveLiveScore(fixture, [final], reopened, previous), null);
  assert.equal(
    resolveLiveScore(fixture, [final], kickoff + LIVE_MATCH_WINDOW_MS + 1),
    null,
  );
  assert.equal(
    resolveLiveScore(
      fixture,
      [{ ...final, observedAt: kickoff - 1 }],
      reopened,
    ),
    null,
  );
});

test("an expired provider report cannot outvote a fresh report from another source", () => {
  const outdated = score("a", { home: 2 });
  const previous = resolveLiveScore(fixture, [outdated], now)!;
  const time = now + LIVE_SCORE_TTL_MS;
  const fresh = score("b", { observedAt: time, minute: 65 });
  assert.equal(
    resolveLiveScore(fixture, [outdated, fresh], time, previous)?.home,
    1,
  );
});

test("a score-only report can corroborate a final but a disputed scoreline cannot close the game", () => {
  const now = kickoff + 110 * 60_000;
  const fullTime = score("a", { phase: "finished", observedAt: now });
  const hint = score("b", { scoreOnly: true, phase: "live", observedAt: now });
  assert.equal(
    resolveLiveScore(fixture, [fullTime, hint], now)?.phase,
    "finished",
  );
  assert.equal(
    resolveLiveScore(fixture, [fullTime, { ...hint, home: 2 }], now),
    null,
  );
});

test("a provider cannot finish a game before 90 minutes from kickoff", () => {
  const early = score("sportscore", {
    phase: "finished",
    observedAt: kickoff + 56 * 60_000,
  });
  assert.equal(resolveLiveScore(fixture, [early], now), null);
  const live = score("thscore", { phase: "halftime" });
  assert.equal(
    resolveLiveScore(fixture, [early, live], now)?.phase,
    "halftime",
  );
  const finishedAt = kickoff + 90 * 60_000;
  assert.equal(
    resolveLiveScore(
      fixture,
      [{ ...early, observedAt: finishedAt }],
      finishedAt,
    )?.phase,
    "finished",
  );
});
