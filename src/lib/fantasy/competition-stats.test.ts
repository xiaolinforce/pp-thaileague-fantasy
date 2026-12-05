import assert from "node:assert/strict";
import test from "node:test";
import {
  addSeasonStatTotals,
  calculateFiveFixtureForm,
  EMPTY_SEASON_STAT_TOTALS,
  getRecentFixturePoints,
  matchOfficialSeasonPlayer,
} from "./competition-stats.ts";

test("form averages the last five club fixtures and counts a DNP as zero", () => {
  assert.equal(
    calculateFiveFixtureForm([
      { fixtureId: "5", matchweek: 5, points: 10 },
      { fixtureId: "4", matchweek: 4, points: 0 },
      { fixtureId: "3", matchweek: 3, points: 5 },
      { fixtureId: "2", matchweek: 2, points: 0 },
      { fixtureId: "1", matchweek: 1, points: 5 },
      { fixtureId: "old", matchweek: 0, points: 99 },
    ]),
    4,
  );
});

test("form skips a published score while Fantasy is pending and adds it after import", () => {
  const fixtures = Array.from({ length: 6 }, (_, i) => ({
    id: String(i + 1),
    matchweek: i + 1,
    kickoffAt: null,
    status: "finished",
    awaitingMatchImport: i === 5,
  }));
  const points = new Map([
    ["1", 10],
    ["2", 5],
    ["4", 5],
    ["5", 5],
  ]);
  const pending = getRecentFixturePoints(fixtures, points);
  assert.deepEqual(
    pending.map((fixture) => fixture.fixtureId),
    ["5", "4", "3", "2", "1"],
  );
  assert.equal(pending[2].points, 0);
  assert.equal(calculateFiveFixtureForm(pending), 5);

  fixtures[5].awaitingMatchImport = false;
  points.set("6", 3);
  const imported = getRecentFixturePoints(fixtures, points);
  assert.deepEqual(
    imported.map((fixture) => fixture.fixtureId),
    ["6", "5", "4", "3", "2"],
  );
  assert.equal(calculateFiveFixtureForm(imported), 3.6);
});

test("official players only match an exact unique name inside the same club", () => {
  const candidates = [
    { playerId: "a", clubExternalId: "10", fullNameEn: "John Smith" },
    { playerId: "b", clubExternalId: "20", fullNameEn: "John Smith" },
  ];
  assert.deepEqual(
    matchOfficialSeasonPlayer(
      { personId: "100", clubExternalId: "10", fullNameEn: "Jöhn Smith" },
      candidates,
      {},
    ),
    { status: "matched", playerId: "a", method: "exact_name" },
  );
  assert.equal(
    matchOfficialSeasonPlayer(
      { personId: "101", clubExternalId: "30", fullNameEn: "John Smith" },
      candidates,
      {},
    ).status,
    "unmatched",
  );
});

test("manual official person overrides use stable local player ids", () => {
  assert.deepEqual(
    matchOfficialSeasonPlayer(
      { personId: "100", clubExternalId: "10", fullNameEn: "Different Name" },
      [{ playerId: "a", clubExternalId: "10", fullNameEn: "John Smith" }],
      { "100": "a" },
    ),
    { status: "matched", playerId: "a", method: "manual" },
  );
});

test("form uses completed fixtures available when fewer than five exist", () => {
  assert.equal(
    calculateFiveFixtureForm([
      { fixtureId: "2", matchweek: 2, points: 0 },
      { fixtureId: "1", matchweek: 1, points: 6 },
    ]),
    3,
  );
  assert.equal(calculateFiveFixtureForm([]), 0);
});

test("season aggregates combine multiple official registration rows", () => {
  assert.deepEqual(
    addSeasonStatTotals(EMPTY_SEASON_STAT_TOTALS, {
      ...EMPTY_SEASON_STAT_TOTALS,
      appearances: 4,
      goals: 2,
      sourceAssists: 1,
    }),
    {
      ...EMPTY_SEASON_STAT_TOTALS,
      appearances: 4,
      goals: 2,
      sourceAssists: 1,
    },
  );
});
