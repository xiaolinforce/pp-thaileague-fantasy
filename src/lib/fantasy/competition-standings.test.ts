import assert from "node:assert/strict";
import test from "node:test";
import {
  compareStandings,
  deriveStanding,
  EMPTY_STANDING_COUNTS,
  recentForm,
  standingsFromResults,
  standingsZoneRanges,
  validateStandingsSubmission,
  validateStandingsZones,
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
    zones: { continentalPlaces: 1, relegationPlaces: 1 },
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

test("standing zones use published positions and can be disabled independently", () => {
  assert.deepEqual(
    standingsZoneRanges({ continentalPlaces: 3, relegationPlaces: 3 }, 16),
    [
      { zone: "continental", first: 1, last: 3 },
      { zone: "relegation", first: 14, last: 16 },
    ],
  );
  assert.deepEqual(
    standingsZoneRanges({ continentalPlaces: 0, relegationPlaces: 1 }, 18),
    [{ zone: "relegation", first: 18, last: 18 }],
  );
  assert.deepEqual(
    standingsZoneRanges({ continentalPlaces: 2, relegationPlaces: 0 }, 16),
    [{ zone: "continental", first: 1, last: 2 }],
  );
  assert.deepEqual(
    standingsZoneRanges({ continentalPlaces: 0, relegationPlaces: 0 }, 16),
    [],
  );
});

test("standing zones reject non-integer, out-of-range, and overlapping counts", () => {
  for (const continentalPlaces of [-1, 1.5, NaN, 17, 14]) {
    assert.ok(
      validateStandingsZones({ continentalPlaces, relegationPlaces: 3 }, 16),
    );
  }
  assert.equal(
    validateStandingsZones({ continentalPlaces: 3, relegationPlaces: 3 }, 6),
    null,
  );
  assert.deepEqual(
    standingsZoneRanges({ continentalPlaces: 3, relegationPlaces: 3 }, 1),
    [],
  );
});
