import assert from "node:assert/strict";
import { test } from "node:test";
import type { thaiFootballMatches } from "../../src/db/schema";
import {
  parseThaiFootballImport,
  planThaiFootballImport,
  thaiFootballImportMessages,
  THAI_FOOTBALL_IMPORT_MAX_BYTES,
  THAI_FOOTBALL_IMPORT_MAX_ROWS,
} from "../../src/lib/thai-football-import";

type Match = typeof thaiFootballMatches.$inferSelect;

const calendarMatch = {
  sourceKey: "sanctioned-cup:match-1",
  matchDate: "2027-03-06",
  kickoffTime: "18:00",
  status: "scheduled",
  competition: "ถ้วยทดสอบ",
  competitionEn: "Test Cup",
  home: { name: "สโมสรหนึ่ง", kind: "club", countryCode: "th" },
  away: { nameEn: "Club Two", kind: "club", countryCode: "sg" },
  sourceUrl: "https://example.org/match-1",
};

function plan(
  records: unknown[],
  existing: Match[] = [],
  clubs: Parameters<typeof planThaiFootballImport>[2] = [],
) {
  const parsed = parseThaiFootballImport(JSON.stringify(records));
  assert.ok(parsed.ok);
  return planThaiFootballImport(parsed.input, existing, clubs);
}

function persisted(records = [calendarMatch], index = 0): Match {
  const preview = plan(records);
  assert.equal(preview.writes.length, records.length);
  const at = new Date("2027-01-01T00:00:00Z");
  return {
    ...preview.writes[index].values,
    id: "56f5f4a4-af28-4402-a39d-a6519a325bb4",
    revision: 1,
    createdAt: at,
    updatedAt: at,
  };
}

test("supports arrays and wrapped JSON, including BOM, with byte and row bounds", () => {
  assert.equal(
    parseThaiFootballImport(
      `\uFEFF ${JSON.stringify({ matches: [calendarMatch] })}`,
    ).ok,
    true,
  );
  assert.deepEqual(parseThaiFootballImport("{oops"), {
    ok: false,
    error: thaiFootballImportMessages.invalidJson,
  });
  assert.deepEqual(parseThaiFootballImport("[]"), {
    ok: false,
    error: thaiFootballImportMessages.invalidList,
  });
  assert.deepEqual(
    parseThaiFootballImport("ก".repeat(THAI_FOOTBALL_IMPORT_MAX_BYTES / 2)),
    {
      ok: false,
      error: thaiFootballImportMessages.tooLarge,
    },
  );
  assert.deepEqual(
    parseThaiFootballImport(
      JSON.stringify(Array(THAI_FOOTBALL_IMPORT_MAX_ROWS + 1).fill({})),
    ),
    { ok: false, error: thaiFootballImportMessages.tooManyRows },
  );
});

test("previews new matches, updates and stored duplicates together", () => {
  const original = persisted();
  const different = {
    ...calendarMatch,
    sourceKey: "sanctioned-cup:match-2",
    matchDate: "2027-05-10",
  };
  const other = {
    ...persisted([different]),
    id: "fdbb74b1-d846-4119-99e5-2a654e61a614",
  };
  const preview = plan(
    [
      {
        ...calendarMatch,
        sourceKey: "sanctioned-cup:match-3",
        matchDate: "2027-06-01",
        status: "finished",
        homeScore: 1,
        awayScore: 1,
        homePenalties: 4,
        awayPenalties: 2,
      },
      {
        sourceKey: calendarMatch.sourceKey,
        kickoffTime: null,
        status: "finished",
        homeScore: 2,
        awayScore: 1,
        homePenalties: 5,
        awayPenalties: 4,
      },
      different,
    ],
    [original, other],
  );
  assert.deepEqual(
    preview.rows.map((row) => row.kind),
    ["new", "update", "duplicate"],
  );
  assert.deepEqual(preview.rows[0].newDetails, {
    kickoffTime: "18:00",
    status: "finished",
    score: "1–1",
    shootout: "4–2",
  });
  assert.equal(preview.writes[1].values.kickoffTime, null);
  assert.equal(preview.writes[1].values.sourceUrl, calendarMatch.sourceUrl);
  assert.equal(preview.writes[1].values.homeName, calendarMatch.home.name);
  assert.deepEqual(
    preview.rows[1].changes?.find((change) => change.field === "kickoffTime"),
    { field: "kickoffTime", before: "18:00", after: null },
  );
});

test("flags an ambiguous natural match and lets an explicit stored ID reconcile it", () => {
  const original = persisted();
  const { sourceKey: _unused, ...record } = calendarMatch;
  void _unused;
  assert.equal(plan([record], [original]).rows[0].kind, "duplicate");
  const imported = { ...record, competition: "TEST CUP", kickoffTime: "21:00" };
  const conflict = plan([imported], [original]);
  assert.equal(conflict.rows[0].kind, "issue");
  assert.equal(conflict.rows[0].candidates?.[0].id, original.id);
  const renamedFixture = plan(
    [{ ...imported, matchId: original.id }],
    [original],
  );
  assert.equal(renamedFixture.rows[0].kind, "update");
  assert.equal(renamedFixture.writes[0].values.sourceKey, original.sourceKey);
});

test("allows stable source keys to reschedule and rejects conflicting explicit identities", () => {
  const original = persisted();
  const other = {
    ...original,
    id: "b2d78e3c-f662-48bd-87c2-84dabe8c2521",
    sourceKey: "sanctioned-cup:match-2",
    matchDate: "2027-03-14",
  };
  const preview = plan(
    [{ sourceKey: original.sourceKey, matchDate: "2027-03-10" }],
    [original, other],
  );
  assert.equal(preview.rows[0].kind, "update");
  assert.equal(preview.writes[0].before?.id, original.id);
  assert.equal(
    plan(
      [{ sourceKey: other.sourceKey, matchId: original.id }],
      [original, other],
    ).rows[0].error,
    thaiFootballImportMessages.mismatchedId,
  );
  assert.equal(
    plan([{ matchId: original.id }]).rows[0].error,
    thaiFootballImportMessages.missingId,
  );
});

test("preserves omitted legacy values and accepts a full supported batch", () => {
  const original = {
    ...persisted(),
    homeName: " สโมสรหนึ่ง ",
    status: "time_tbc" as const,
  };
  const update = plan(
    [{ matchId: original.id, kickoffTime: "15:00" }],
    [original],
  );
  assert.equal(update.writes[0].values.homeName, original.homeName);
  assert.equal(update.writes[0].values.status, original.status);
  assert.deepEqual(
    update.rows[0].changes?.map(({ field }) => field),
    ["kickoffTime"],
  );

  const records = Array.from(
    { length: THAI_FOOTBALL_IMPORT_MAX_ROWS },
    (_, index) => ({
      ...calendarMatch,
      sourceKey: `batch-cup:match-${index}`,
      matchDate: new Date(Date.UTC(2027, 0, index + 1))
        .toISOString()
        .slice(0, 10),
    }),
  );
  assert.equal(plan(records).writes.length, THAI_FOOTBALL_IMPORT_MAX_ROWS);
});

test("deduplicates identical file rows and marks inconsistent claims for the same match", () => {
  const identical = plan([calendarMatch, calendarMatch]);
  assert.deepEqual(
    identical.rows.map((row) => row.kind),
    ["new", "duplicate"],
  );
  assert.equal(identical.writes.length, 1);
  const conflicting = plan([
    calendarMatch,
    { ...calendarMatch, kickoffTime: "21:00" },
  ]);
  assert.deepEqual(
    conflicting.rows.map((row) => row.kind),
    ["issue", "issue"],
  );
  assert.equal(conflicting.writes.length, 0);
});

test("resolves known Thai League club slugs and identifies invalid fields or clubs", () => {
  const home = {
    id: "18af0b43-a90a-4969-aecf-735ad5002e80",
    slug: "club-one",
    nameTh: "สโมสรหนึ่ง",
    nameEn: "Club One",
  };
  const withClub = {
    ...calendarMatch,
    home: { ...calendarMatch.home, clubSlug: home.slug },
  };
  const preview = plan([withClub], [], [home]);
  assert.equal(preview.writes[0].values.homeClubId, home.id);
  const stored = { ...persisted(), homeClubId: home.id, homeName: null };
  assert.equal(
    plan([{ ...withClub, sourceKey: "other-provider:42" }], [stored], [home])
      .rows[0].candidates?.[0].id,
    stored.id,
  );
  const errors = plan([
    withClub,
    { ...calendarMatch, away: { ...calendarMatch.away, coutnry: "sg" } },
    { ...calendarMatch, homeScore: "1" },
    {
      ...calendarMatch,
      status: "finished",
      homeScore: 1,
      awayScore: 1,
      homePenalties: 5,
    },
  ]).rows;
  assert.deepEqual(
    errors.map((row) => row.line),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    errors.map((row) => row.field),
    ["home.clubSlug", "away.coutnry", "homeScore", undefined],
  );
  assert.ok(errors.every((row) => row.kind === "issue"));
});
