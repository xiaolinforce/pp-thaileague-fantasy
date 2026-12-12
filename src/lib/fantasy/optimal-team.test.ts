import assert from "node:assert/strict";
import test from "node:test";

import {
  findOptimalTeam as findOptimalTeamWithRules,
  hasCurrentOptimalTeam,
  optimalTeamVersion,
  type OptimalTeamCandidate,
} from "./optimal-team.ts";
import {
  LEGACY_FANTASY_RULES,
  THAI_LEAGUE_FANTASY_RULES,
  resolvePlayerTier,
  type FantasyPosition,
} from "./rules.ts";
const findOptimalTeam = (candidates: OptimalTeamCandidate[]) =>
  findOptimalTeamWithRules(candidates, LEGACY_FANTASY_RULES);

test("backfill accepts complete current results and only compatible legacy versions", () => {
  const week = {
    status: "final",
    resultStatus: "final",
    tierRulesVersion: "two-tier-v1",
    algorithmVersion: optimalTeamVersion("two-tier-v1"),
    memberCount: 15,
  } as const;
  assert.equal(hasCurrentOptimalTeam(week), true);
  assert.equal(
    hasCurrentOptimalTeam({
      ...week,
      status: "provisional",
      resultStatus: "provisional",
    }),
    true,
  );
  const legacy = {
    ...week,
    tierRulesVersion: "four-tier-v1",
    algorithmVersion: "canonical-full-squad-v2",
  } as const;
  assert.equal(hasCurrentOptimalTeam(legacy), true);
  assert.equal(
    hasCurrentOptimalTeam({
      ...legacy,
      algorithmVersion: optimalTeamVersion("four-tier-v1"),
    }),
    true,
  );
  assert.equal(
    hasCurrentOptimalTeam({ ...legacy, resultStatus: "provisional" }),
    false,
  );
  assert.equal(hasCurrentOptimalTeam({ ...legacy, memberCount: 14 }), false);
  assert.equal(
    hasCurrentOptimalTeam({
      ...week,
      algorithmVersion: legacy.algorithmVersion,
    }),
    false,
  );
  assert.equal(
    hasCurrentOptimalTeam({
      ...week,
      algorithmVersion: optimalTeamVersion("four-tier-v1"),
    }),
    false,
  );
  assert.equal(
    hasCurrentOptimalTeam({
      ...week,
      algorithmVersion: null,
      resultStatus: null,
      memberCount: 0,
    }),
    false,
  );
});

const positionCounts: Record<FantasyPosition, number> = {
  goalkeeper: 2,
  defender: 5,
  midfielder: 5,
  forward: 3,
};

function legalPool(multiplier = 1): OptimalTeamCandidate[] {
  const candidates: OptimalTeamCandidate[] = [];
  let index = 0;
  for (const [position, count] of Object.entries(positionCounts) as Array<
    [FantasyPosition, number]
  >) {
    for (let copy = 0; copy < count * multiplier; copy += 1) {
      candidates.push({
        id: `${position}-${copy}`,
        clubId: `club-${index % Math.max(5, multiplier * 4)}`,
        position,
        tier:
          multiplier === 1
            ? ([1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4][index] ?? 4)
            : (index % 4) + 1,
        isThai: index % 3 !== 0,
        minutes: 90,
        points: 20 - copy,
      });
      index += 1;
    }
  }
  return candidates;
}

test("finds a legal squad and applies normal captain scoring", () => {
  const result = findOptimalTeam(legalPool());
  assert.ok(result);
  assert.equal(result.members.length, 15);
  assert.equal(
    result.members.filter((member) => member.lineupRole === "starter").length,
    11,
  );
  assert.equal(
    result.members.filter((member) => member.captainRole === "captain").length,
    1,
  );
  assert.equal(
    result.members.filter((member) => member.captainRole === "vice_captain")
      .length,
    1,
  );
  assert.equal(result.score.transferPoints, 0);
  assert.equal(
    result.score.totalPoints,
    result.score.lineupPoints + result.score.captainBonus,
  );
});

test("returns a deterministic result when scores tie", () => {
  const pool = legalPool().map((candidate) => ({ ...candidate, points: 2 }));
  assert.deepEqual(findOptimalTeam(pool), findOptimalTeam([...pool].reverse()));
});

test("uses score-ordered captaincy and the strongest legal bench", () => {
  const starterScores = new Map([
    ["goalkeeper-0", 30],
    ["defender-0", 29],
    ["defender-1", 28],
    ["defender-2", 27],
    ["midfielder-0", 26],
    ["midfielder-1", 25],
    ["midfielder-2", 24],
    ["midfielder-3", 23],
    ["forward-0", 22],
    ["forward-1", 21],
    ["forward-2", 20],
  ]);
  const pool = legalPool().map((candidate) => ({
    ...candidate,
    points: starterScores.get(candidate.id) ?? 0,
  }));
  const clone = (
    sourceId: string,
    replacementId: string,
    points: number,
  ): OptimalTeamCandidate => {
    const source = pool.find((candidate) => candidate.id === sourceId);
    assert.ok(source);
    return {
      ...source,
      id: replacementId,
      clubId: `club-${replacementId}`,
      tier: 4,
      points,
    };
  };

  const result = findOptimalTeam([
    ...pool,
    clone("goalkeeper-1", "bench-goalkeeper", 6),
    clone("defender-3", "bench-defender-1", 8),
    clone("defender-4", "bench-defender-2", 7),
    clone("midfielder-4", "bench-midfielder", 9),
  ]);

  assert.ok(result);
  assert.equal(result.score.autoSubstitutions.length, 0);
  assert.equal(
    result.members.find((member) => member.captainRole === "captain")?.id,
    "goalkeeper-0",
  );
  assert.equal(
    result.members.find((member) => member.captainRole === "vice_captain")?.id,
    "defender-0",
  );

  const countedIds = new Set(result.score.countedPlayerIds);
  assert.deepEqual(
    result.members
      .filter((member) => !countedIds.has(member.id))
      .map((member) => member.points)
      .sort((left, right) => right - left),
    [9, 8, 7, 6],
  );
  assert.deepEqual(
    result.members
      .filter(
        (member) =>
          member.lineupRole === "bench" && member.position !== "goalkeeper",
      )
      .sort((left, right) => (left.benchOrder ?? 99) - (right.benchOrder ?? 99))
      .map((member) => member.points),
    [9, 8, 7],
  );
});

test("does not put the captain badge on a zero-minute starter", () => {
  const scores = new Map([
    ["goalkeeper-0", 30],
    ["defender-0", 29],
    ["defender-1", 28],
    ["midfielder-0", 27],
    ["midfielder-1", 26],
    ["midfielder-2", 25],
    ["midfielder-3", 24],
    ["midfielder-4", 23],
    ["forward-0", 22],
    ["forward-1", 21],
    ["forward-2", 20],
  ]);
  const pool = legalPool().map((candidate) => ({
    ...candidate,
    minutes:
      candidate.position === "defender" &&
      candidate.id !== "defender-0" &&
      candidate.id !== "defender-1"
        ? 0
        : candidate.minutes,
    points: scores.get(candidate.id) ?? 0,
  }));

  const result = findOptimalTeam(pool);

  assert.ok(result);
  assert.equal(
    result.members.find((member) => member.captainRole === "captain")?.id,
    "goalkeeper-0",
  );
  assert.equal(
    result.members.find((member) => member.captainRole === "vice_captain")?.id,
    "defender-0",
  );
});

test("certifies the exact result when the linear upper bound is loose", () => {
  const pool = legalPool().map((candidate) => ({ ...candidate, points: -1 }));
  const result = findOptimalTeam(pool);

  assert.ok(result);
  assert.equal(result.score.lineupPoints, -11);
  assert.equal(result.score.captainBonus, -1);
  assert.equal(result.score.totalPoints, -12);
});

test("handles a production-sized player pool", { timeout: 5_000 }, () => {
  const pool = legalPool(31).slice(0, 462);
  const result = findOptimalTeam(pool);
  assert.ok(result);
  assert.equal(result.members.length, 15);
});

test(
  "handles a production-shaped sparse score distribution",
  { timeout: 5_000 },
  () => {
    const scoreBand = [14, 12, 10, 10, 8, 8, 8, 7, 7, 7, 7, 7, 6, 6, 6];
    const pool = legalPool(31)
      .slice(0, 462)
      .map((candidate, index) => ({
        ...candidate,
        clubId: `club-${index % 16}`,
        tier: (index % 4) + 1,
        isThai: index % 3 !== 0,
        minutes: index < 249 ? 90 : 0,
        points: index < 231 ? (scoreBand[index] ?? 2) : 0,
      }));

    const result = findOptimalTeam(pool);
    assert.ok(result);
    assert.equal(result.members.length, 15);
  },
);

test("two-tier optimal teams allow five Level 1 players without changing historical eligibility", () => {
  const elite = new Set([
    "goalkeeper-0",
    "defender-0",
    "defender-1",
    "midfielder-0",
    "forward-0",
  ]);
  const pool = legalPool(2).map((candidate) => ({
    ...candidate,
    tier: elite.has(candidate.id) ? 1 : 2,
    isThai: true,
  }));
  const current = findOptimalTeamWithRules(pool, THAI_LEAGUE_FANTASY_RULES);
  assert.ok(current);
  assert.equal(current.members.filter((p) => p.tier === 1).length, 5);
  assert.ok(current.members.every((p) => p.tier === 1 || p.tier === 2));
  // Every full squad in this pool contains 15 top-two players, illegal under
  // the historical cumulative maximum of six.
  assert.equal(findOptimalTeam(pool), null);
  const legacy = legalPool();
  const before = JSON.stringify(legacy);
  assert.ok(findOptimalTeam(legacy));
  assert.ok(
    findOptimalTeamWithRules(
      legacy.map((p) => ({ ...p, tier: resolvePlayerTier(p.tier) })),
    ),
  );
  assert.equal(JSON.stringify(legacy), before);
});
