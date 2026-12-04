import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseStandingsSnapshot,
  parseStandingsSourceUrl,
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

test("a snapshot preserves the source rank and adjusted points in each group", () => {
  const snapshot = parseStandingsSnapshot(
    JSON.stringify({
      groups: [
        {
          id: "east",
          nameTh: "ตะวันออก",
          nameEn: "East",
          rows: [club, { ...club, nameEn: "Second FC", points: 10 }],
        },
        { id: "west", nameTh: "ตะวันตก", nameEn: "West", rows: [club] },
      ],
    }),
  );

  assert.deepEqual(
    snapshot.groups.map((group) => group.id),
    ["east", "west"],
  );
  assert.deepEqual(
    snapshot.groups[0].rows.map((row) => row.points),
    [8, 10],
  );
});

test("a standalone league table can omit a group heading", () => {
  const snapshot = parseStandingsSnapshot(
    JSON.stringify({ groups: [{ id: "table", rows: [club] }] }),
  );
  assert.equal(snapshot.groups[0].name, null);
});

test("malformed totals, repeated clubs or groups, and empty imports are rejected", () => {
  const group = { id: "table", nameTh: "กลุ่ม", nameEn: "Group", rows: [club] };
  for (const groups of [
    [],
    [{ ...group, rows: [{ ...club, played: 3 }] }],
    [{ ...group, rows: [club, { ...club, nameEn: " example fc " }] }],
    [group, group],
  ]) {
    assert.throws(
      () => parseStandingsSnapshot(JSON.stringify({ groups })),
      StandingsCatalogError,
    );
  }
  assert.throws(() => parseStandingsSnapshot("{"), StandingsCatalogError);
});

test("source links accept HTTP(S) and reject links with credentials", () => {
  assert.equal(
    parseStandingsSourceUrl("https://example.com/table"),
    "https://example.com/table",
  );
  for (const url of [
    "javascript:alert(1)",
    "https://name@example.com/table",
    "/table",
  ]) {
    assert.throws(() => parseStandingsSourceUrl(url), StandingsCatalogError);
  }
});
