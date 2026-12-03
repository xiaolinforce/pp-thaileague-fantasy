import assert from "node:assert/strict";
import test from "node:test";
import {
  compareStandings,
  deriveStanding,
  EMPTY_STANDING_COUNTS,
  recentForm,
  resolveStandingsZones,
  standingsFromResults,
  validateStandingsSubmission,
  validateStandingsZones,
  type StandingZone,
} from "./competition-standings.ts";

const results = [
  { homeEntryId: "a", awayEntryId: "b", homeScore: 2, awayScore: 0 },
  { homeEntryId: "c", awayEntryId: "a", homeScore: 1, awayScore: 1 },
  { homeEntryId: "b", awayEntryId: "c", homeScore: 3, awayScore: 1 },
  { homeEntryId: "a", awayEntryId: "c", homeScore: 0, awayScore: 1 },
];

test("derives played, points with adjustment, and goal difference", () => {
  assert.deepEqual(
    deriveStanding({
      won: 5,
      drawn: 2,
      lost: 1,
      goalsFor: 12,
      goalsAgainst: 7,
      pointsAdjustment: -3,
    }),
    { played: 8, points: 14, goalDifference: 5 },
  );
});

test("builds the table from completed results and ignores unknown clubs", () => {
  const table = standingsFromResults(
    ["a", "b", "c"],
    [
      ...results,
      { homeEntryId: "x", awayEntryId: "a", homeScore: 9, awayScore: 0 },
    ],
  );
  assert.deepEqual(table.get("a"), {
    won: 1,
    drawn: 1,
    lost: 1,
    goalsFor: 3,
    goalsAgainst: 2,
    pointsAdjustment: 0,
  });
  assert.deepEqual(table.get("b"), {
    won: 1,
    drawn: 0,
    lost: 1,
    goalsFor: 3,
    goalsAgainst: 3,
    pointsAdjustment: 0,
  });
});

test("orders by points, then goal difference, then goals scored", () => {
  const base = { ...EMPTY_STANDING_COUNTS, won: 2 };
  const rows = [
    { id: "low-gd", ...base, goalsFor: 4, goalsAgainst: 3 },
    { id: "more-goals", ...base, goalsFor: 6, goalsAgainst: 2 },
    { id: "fewer-goals", ...base, goalsFor: 5, goalsAgainst: 1 },
    { id: "deducted", ...base, won: 3, pointsAdjustment: -4 },
  ];
  assert.deepEqual(
    rows.sort(compareStandings).map((row) => row.id),
    ["more-goals", "fewer-goals", "low-gd", "deducted"],
  );
});

test("form lists the latest results first", () => {
  assert.deepEqual(recentForm("a", results), ["L", "D", "W"]);
  assert.deepEqual(recentForm("c", results, 2), ["W", "L"]);
  assert.deepEqual(recentForm("none", results), []);
});

test("validation requires every active club exactly once with sane values", () => {
  const row = (entryId: string) => ({ entryId, ...EMPTY_STANDING_COUNTS });
  const valid = {
    throughMatchweek: 3,
    rows: [row("a"), row("b")],
    zones: [],
  };
  assert.equal(validateStandingsSubmission(valid, ["a", "b"]), null);
  assert.match(
    validateStandingsSubmission({ ...valid, rows: [row("a")] }, ["a", "b"])
      ?.en ?? "",
    /every club/,
  );
  assert.match(
    validateStandingsSubmission({ ...valid, rows: [row("a"), row("a")] }, [
      "a",
      "b",
    ])?.en ?? "",
    /more than once/,
  );
  assert.match(
    validateStandingsSubmission({ ...valid, rows: [row("a"), row("z")] }, [
      "a",
      "b",
    ])?.en ?? "",
    /not part/,
  );
  assert.match(
    validateStandingsSubmission(
      { ...valid, rows: [{ ...row("a"), won: 1.5 }, row("b")] },
      ["a", "b"],
    )?.en ?? "",
    /Won, drawn and lost/,
  );
  assert.match(
    validateStandingsSubmission(
      { ...valid, rows: [{ ...row("a"), pointsAdjustment: -100 }, row("b")] },
      ["a", "b"],
    )?.en ?? "",
    /adjustments/,
  );
  assert.match(
    validateStandingsSubmission({ ...valid, throughMatchweek: 0 }, ["a", "b"])
      ?.en ?? "",
    /matchweek/,
  );
});

test("legacy counts retain their colors and bilingual labels until groups are saved", () => {
  const legacy = {
    standingsZones: null,
    continentalPlaces: 3,
    relegationPlaces: 3,
  };
  assert.deepEqual(resolveStandingsZones(legacy, 16), [
    {
      positions: [1, 2, 3],
      color: "green",
      labelTh: "พื้นที่โควตาบอลทวีป",
      labelEn: "Continental qualification zone",
    },
    {
      positions: [14, 15, 16],
      color: "red",
      labelTh: "โซนตกชั้น",
      labelEn: "Relegation zone",
    },
  ]);
  assert.deepEqual(resolveStandingsZones(legacy, 1), []);
  assert.deepEqual(
    resolveStandingsZones({ ...legacy, standingsZones: [] }, 16),
    [],
  );
  const custom: StandingZone[] = [
    { positions: [18, 19, 20], color: "red", labelTh: "ตกชั้น", labelEn: "" },
  ];
  assert.deepEqual(
    resolveStandingsZones({ ...legacy, standingsZones: custom }, 20),
    custom,
  );
});

test("zone groups accept nonconsecutive ranks and reject invalid or conflicting definitions", () => {
  const green: StandingZone = {
    positions: [1, 4],
    color: "green",
    labelTh: "ไปบอลทวีป",
    labelEn: "",
  };
  const red: StandingZone = {
    positions: [18, 19, 20],
    color: "red",
    labelTh: "ตกชั้น",
    labelEn: "Relegated",
  };
  assert.equal(validateStandingsZones([green, red], 20), null);
  for (const color of ["light-green", "yellow"] as const) {
    assert.equal(validateStandingsZones([{ ...green, color }, red], 20), null);
  }
  assert.equal(validateStandingsZones([], 20), null);
  assert.ok(validateStandingsZones([red], 16));
  assert.ok(
    validateStandingsZones([green, { ...red, positions: [4, 20] }], 20),
  );
  assert.ok(validateStandingsZones([{ ...red, positions: [18, 18] }], 20));
  for (const positions of [[], [0], [1.5], [NaN]]) {
    assert.ok(validateStandingsZones([{ ...red, positions }], 20));
  }
  assert.ok(validateStandingsZones([{ ...green, labelTh: " " }], 20));
  assert.ok(
    validateStandingsZones([{ ...green, labelEn: "x".repeat(81) }], 20),
  );
  assert.ok(
    validateStandingsZones(
      [{ ...green, color: "blue" } as unknown as StandingZone],
      20,
    ),
  );
});
