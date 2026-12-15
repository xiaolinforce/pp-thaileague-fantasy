import assert from "node:assert/strict";
import test from "node:test";

import {
  aggregateDisplayedPoints,
  type PlayerPointsRow,
  getDisplayedPlayerPoints,
  getDisplayedCaptainBonus,
  getBreakdownLabel,
  sortBenchMembersForDisplay,
  summarizeGameweekScores,
} from "./points-presentation.ts";

test("combines displayed squads across fixtures and keeps missing players pending until final", () => {
  const points: PlayerPointsRow[] = [
    {
      fantasyPlayerId: "shared",
      minutes: 75,
      totalPoints: 6,
      breakdown: { appearance: 2, goals: 4 },
    },
    {
      fantasyPlayerId: "shared",
      minutes: 30,
      totalPoints: 1,
      breakdown: { appearance: 1 },
    },
    {
      fantasyPlayerId: "other",
      minutes: 90,
      totalPoints: 2,
      breakdown: { appearance: 2 },
    },
  ];
  const ids = ["shared", "leader"];
  const combined = {
    fantasyPlayerId: "shared",
    minutes: 105,
    totalPoints: 7,
    breakdown: { appearance: 3, goals: 4 },
  };
  assert.deepEqual(aggregateDisplayedPoints(points, ids, false), [combined]);
  assert.deepEqual(aggregateDisplayedPoints(points, ids, true), [
    combined,
    {
      fantasyPlayerId: "leader",
      minutes: 0,
      totalPoints: 0,
      breakdown: { appearance: 0 },
    },
  ]);
  assert.deepEqual(aggregateDisplayedPoints(points, [], true), []);
});

test("localizes canonical and snake-case score breakdown keys", () => {
  assert.equal(getBreakdownLabel("cleanSheet", "th"), "คลีนชีต");
  assert.equal(getBreakdownLabel("clean_sheet", "th"), "คลีนชีต");
  assert.equal(getBreakdownLabel("penalty_saves", "en"), "Penalty saves");
  assert.equal(getBreakdownLabel("unexpected_source_key", "th"), "คะแนนอื่น");
  assert.equal(
    getBreakdownLabel("unexpected_source_key", "en"),
    "Other points",
  );
});

test("shows the scoring captain's already-multiplied contribution", () => {
  assert.equal(
    getDisplayedPlayerPoints({
      rawPoints: 6,
      counted: true,
      isScoringCaptain: true,
      captainMultiplier: 2,
    }),
    12,
  );
  assert.equal(
    getDisplayedPlayerPoints({
      rawPoints: 6,
      counted: true,
      isScoringCaptain: true,
      captainMultiplier: 3,
    }),
    18,
  );
  assert.equal(
    getDisplayedPlayerPoints({
      rawPoints: 6,
      counted: false,
      isScoringCaptain: true,
      captainMultiplier: 3,
    }),
    6,
  );
});

test("captain and stand-in bonus rows reconcile with positive, zero and negative totals", () => {
  for (const rawPoints of [5, 0, -2]) {
    for (const captainMultiplier of [2, 3] as const) {
      const contribution = getDisplayedPlayerPoints({
        rawPoints,
        counted: true,
        isScoringCaptain: true,
        captainMultiplier,
      });
      const bonus = getDisplayedCaptainBonus(contribution, rawPoints);
      assert.equal(rawPoints + Number(bonus), contribution);
    }
  }
  assert.equal(getDisplayedCaptainBonus(15, 5), "+10");
  assert.equal(getDisplayedCaptainBonus(-6, -2), "-4");
});

test("keeps an auto-subbed goalkeeper in the goalkeeper bench slot", () => {
  const squad = [
    { fantasyPlayerId: "starting-goalkeeper", benchOrder: null },
    { fantasyPlayerId: "bench-goalkeeper", benchOrder: 0 },
    { fantasyPlayerId: "defender", benchOrder: 1 },
    { fantasyPlayerId: "midfielder", benchOrder: 2 },
    { fantasyPlayerId: "forward", benchOrder: 3 },
  ];
  const displayedBench = [squad[2], squad[3], squad[4], squad[0]];

  assert.deepEqual(
    sortBenchMembersForDisplay(displayedBench, squad, [
      { out: "starting-goalkeeper", in: "bench-goalkeeper" },
    ]).map((member) => member.fantasyPlayerId),
    ["starting-goalkeeper", "defender", "midfielder", "forward"],
  );
});

test("summarizes every non-empty team and includes the current team", () => {
  assert.deepEqual(summarizeGameweekScores([]), {
    averagePoints: 0,
    highestPoints: 0,
  });
  assert.deepEqual(
    summarizeGameweekScores([{ playerCount: 15, totalPoints: 80 }]),
    {
      averagePoints: 80,
      highestPoints: 80,
    },
  );
  assert.deepEqual(
    summarizeGameweekScores([
      { playerCount: 15, totalPoints: 80 },
      { playerCount: 15, totalPoints: 61 },
      { playerCount: 15, totalPoints: 99 },
    ]),
    {
      averagePoints: 80,
      highestPoints: 99,
    },
  );
});

test("excludes teams without players from the persisted summary", () => {
  assert.deepEqual(
    summarizeGameweekScores([
      { playerCount: 0, totalPoints: 0 },
      { playerCount: 15, totalPoints: 12 },
    ]),
    {
      averagePoints: 12,
      highestPoints: 12,
    },
  );
  assert.deepEqual(
    summarizeGameweekScores([{ playerCount: 0, totalPoints: 0 }]),
    { averagePoints: 0, highestPoints: 0 },
  );
});

test("preserves zero and negative scores", () => {
  assert.deepEqual(
    summarizeGameweekScores([{ playerCount: 15, totalPoints: 0 }]),
    { averagePoints: 0, highestPoints: 0 },
  );
  assert.deepEqual(
    summarizeGameweekScores([
      { playerCount: 15, totalPoints: -4 },
      { playerCount: 15, totalPoints: -2 },
    ]),
    { averagePoints: -3, highestPoints: -2 },
  );
});
