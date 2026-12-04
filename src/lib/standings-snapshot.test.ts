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

const east = { id: "east", nameTh: "ตะวันออก", nameEn: "East", rows: [club] };
const west = { id: "west", nameTh: "ตะวันตก", nameEn: "West", rows: [club] };

test("a grouped snapshot keeps each table name, order, and team totals", () => {
  const result = parseStandingsSnapshot(
    JSON.stringify({
      groups: [
        east,
        {
          ...west,
          rows: [
            { ...club, points: 10 },
            { ...club, nameEn: "Second FC", points: 5 },
          ],
        },
      ],
    }),
  );
  assert.deepEqual(
    result.groups.map(({ id, name }) => ({ id, name })),
    [
      { id: "east", name: { th: "ตะวันออก", en: "East" } },
      { id: "west", name: { th: "ตะวันตก", en: "West" } },
    ],
  );
  assert.deepEqual(
    result.groups.map(({ rows }) => rows.map(({ points }) => points)),
    [[8], [10, 5]],
  );
});

test("grouped imports require distinct IDs and bilingual names", () => {
  for (const groups of [
    [east, { ...west, id: "east" }],
    [east, { ...west, nameEn: undefined }],
    [east, { ...west, rows: [] }],
  ]) {
    assert.throws(
      () => parseStandingsSnapshot(JSON.stringify({ groups })),
      StandingsCatalogError,
    );
  }
  assert.throws(
    () =>
      parseStandingsSnapshot(
        JSON.stringify({
          groups: [east, west],
          rows: [club],
        }),
      ),
    StandingsCatalogError,
  );
});

test("large imports preserve order beyond twelve tables", () => {
  const teams = Array.from({ length: 25 }, (_, index) => ({
    ...club,
    nameEn: `Example FC ${index + 1}`,
  }));
  const groups = Array.from({ length: 60 }, (_, index) => ({
    ...east,
    id: `group-${index}`,
    rows: teams,
  }));
  const result = parseStandingsSnapshot(JSON.stringify({ groups }));
  assert.deepEqual(
    result.groups.map(({ id, rows }) => [id, rows.length]),
    groups.map(({ id, rows }) => [id, rows.length]),
  );
});
