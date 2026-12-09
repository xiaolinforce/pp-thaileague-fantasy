import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FINAL_SCORE_RETENTION_MS,
  rememberFinalScores,
  restoreFinalScores,
} from "./final-scores";
import { fixtureKey, LIVE_MATCH_WINDOW_MS, resolveLiveScore } from "./model";

const kickoff = Date.parse("2026-12-06T11:30:00Z");
const observedAt = kickoff + 125 * 60_000;
const fixture = {
  id: "fixture",
  kickoffAt: new Date(kickoff).toISOString(),
  status: "scheduled",
  competition: "Thai League 1",
  homeName: "Buriram United",
  awayName: "Port FC",
};
const report = {
  source: "sportscore",
  phase: "finished" as const,
  home: 2,
  away: 2,
  observedAt,
};
const final = resolveLiveScore(fixture, [report], observedAt)!;

function memoryStorage(initial: string | null = null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
  };
}

test("restores a verified full time after reload without a new provider response", () => {
  const storage = memoryStorage();
  rememberFinalScores([final], observedAt, storage);

  for (const now of [
    observedAt + 15 * 60_000,
    kickoff + LIVE_MATCH_WINDOW_MS + 1,
  ]) {
    const score = restoreFinalScores(
      [fixture],
      ["sportscore"],
      now,
      storage,
    ).get(fixture.id);
    assert.deepEqual(
      [score?.phase, score?.home, score?.away],
      ["finished", 2, 2],
    );
  }
});

test("ignores stored scores for published, rescheduled or disabled fixtures and after expiry", () => {
  const storage = memoryStorage();
  rememberFinalScores([final], observedAt, storage);
  const now = observedAt + 1;
  for (const current of [
    { ...fixture, status: "finished" },
    { ...fixture, status: "postponed" },
    { ...fixture, kickoffAt: new Date(kickoff + 60_000).toISOString() },
  ]) {
    assert.equal(
      restoreFinalScores([current], ["sportscore"], now, storage).size,
      0,
    );
  }
  assert.equal(
    restoreFinalScores([fixture], ["thscore"], now, storage).size,
    0,
  );
  assert.equal(
    restoreFinalScores(
      [fixture],
      ["sportscore"],
      kickoff + FINAL_SCORE_RETENTION_MS + 1,
      storage,
    ).size,
    0,
  );
});

test("a later browser read ignores a running score, malformed data and inaccessible storage", () => {
  const storage = memoryStorage();
  rememberFinalScores([{ ...final, phase: "live" }], observedAt, storage);
  assert.equal(
    restoreFinalScores([fixture], ["sportscore"], observedAt, storage).size,
    0,
  );
  storage.setItem("", "{");
  assert.equal(
    restoreFinalScores([fixture], ["sportscore"], observedAt, storage).size,
    0,
  );
  const unavailable = {
    getItem() {
      throw new Error("storage disabled");
    },
    setItem() {
      throw new Error("storage disabled");
    },
  };
  assert.doesNotThrow(() =>
    rememberFinalScores([final], observedAt, unavailable),
  );
  assert.equal(
    restoreFinalScores([fixture], ["sportscore"], observedAt, unavailable).size,
    0,
  );
});

test("ignores a prematurely finished score saved by an older browser build", () => {
  const premature = { ...report, observedAt: kickoff + 56 * 60_000 };
  const storage = memoryStorage(
    JSON.stringify({ [fixtureKey(fixture)]: premature }),
  );
  assert.equal(
    restoreFinalScores([fixture], ["sportscore"], observedAt, storage).size,
    0,
  );
});

test("restores a tied Cup result only with a decisive shootout tally", () => {
  const cup = { ...fixture, organizerTournamentId: "231" };
  const reports = (
    score: typeof report & { homePens?: number; awayPens?: number },
  ) => memoryStorage(JSON.stringify({ [fixtureKey(cup)]: score }));
  const restore = (storage: ReturnType<typeof reports>) =>
    restoreFinalScores([cup], ["sportscore"], observedAt, storage).get(cup.id);
  assert.equal(restore(reports(report)), undefined);
  assert.equal(
    restore(reports({ ...report, homePens: 4, awayPens: 4 })),
    undefined,
  );
  assert.equal(
    restore(reports({ ...report, homePens: 5, awayPens: 4 }))?.homePens,
    5,
  );
});
