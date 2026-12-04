import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseStandingsSnapshot,
  StandingsCatalogError,
} from "./standings-snapshot.ts";

const club = {
  nameTh: "ทีมตัวอย่าง",
  nameEn: "Example FC",
  played: 5,
  won: 3,
  drawn: 1,
  lost: 1,
  goalsFor: 7,
  goalsAgainst: 3,
  points: 8,
};

test("a snapshot preserves the source rank and adjusted points for one table", () => {
  const snapshot = parseStandingsSnapshot(
    JSON.stringify({
      rows: [club, { ...club, nameEn: "Second FC", points: 10 }],
    }),
  );

  assert.deepEqual(
    snapshot.groups[0].rows.map((row) => row.points),
    [8, 10],
  );
});

test("the previous single-group format resolves to the same table", () => {
  const snapshot = parseStandingsSnapshot(
    JSON.stringify({ groups: [{ id: "table", rows: [club] }] }),
  );
  assert.deepEqual(
    snapshot,
    parseStandingsSnapshot(JSON.stringify({ rows: [club] })),
  );
});

test("malformed totals, repeated clubs, and empty imports are rejected", () => {
  const group = { id: "table", nameTh: "กลุ่ม", nameEn: "Group", rows: [club] };
  for (const groups of [
    [],
    [{ ...group, rows: [{ ...club, played: 3 }] }],
    [{ ...group, rows: [club, { ...club, nameEn: " example fc " }] }],
  ]) {
    assert.throws(
      () => parseStandingsSnapshot(JSON.stringify({ groups })),
      StandingsCatalogError,
    );
  }
  assert.throws(() => parseStandingsSnapshot("{"), StandingsCatalogError);
});

test("two regions must be imported under different competitions", () => {
  assert.throws(
    () =>
      parseStandingsSnapshot(
        JSON.stringify({
          groups: [
            { id: "east", rows: [club] },
            { id: "west", rows: [club] },
          ],
        }),
      ),
    /Use separate competitions for separate tables/,
  );
});
