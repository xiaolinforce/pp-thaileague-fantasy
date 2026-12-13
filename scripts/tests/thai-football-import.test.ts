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

const homeClub = {
  id: "18af0b43-a90a-4969-aecf-735ad5002e80",
  slug: "club-one",
  nameTh: "สโมสรหนึ่ง",
  nameEn: "Club One",
};

const externalTeam = {
  id: "9ba7cdc2-0206-4af8-a8f7-631e571417b7",
  nameTh: "สโมสรสอง",
  nameEn: "Club Two",
  shortNameTh: "ทีมสอง",
  shortNameEn: "Two",
  kind: "club" as const,
  countryCode: "sg",
  revision: 3,
};

const legacyCalendarMatch = {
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

const calendarMatch = {
  ...legacyCalendarMatch,
  home: { ...legacyCalendarMatch.home, clubSlug: homeClub.slug },
  away: { ...legacyCalendarMatch.away, externalTeamId: externalTeam.id },
};

function plan(
  records: unknown[],
  existing: Match[] = [],
  clubs: Parameters<typeof planThaiFootballImport>[2] = [homeClub],
  externalTeams: Parameters<typeof planThaiFootballImport>[3] = [externalTeam],
) {
  const parsed = parseThaiFootballImport(JSON.stringify(records));
  assert.ok(parsed.ok);
  return planThaiFootballImport(parsed.input, existing, clubs, externalTeams);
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

function legacyPersisted(): Match {
  return { ...persisted(), homeClubId: null, awayExternalTeamId: null };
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
  const original = legacyPersisted();
  const { sourceKey: _unused, ...record } = legacyCalendarMatch;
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
    ...legacyPersisted(),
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
  const preview = plan([calendarMatch]);
  assert.equal(preview.writes[0].values.homeClubId, homeClub.id);
  const stored = { ...persisted(), homeName: null };
  assert.equal(
    plan([{ ...calendarMatch, sourceKey: "other-provider:42" }], [stored])
      .rows[0].candidates?.[0].id,
    stored.id,
  );
  const errors = plan([
    { ...calendarMatch, home: { ...calendarMatch.home, clubSlug: "missing" } },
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

test("resolves an external team ID and snapshots names for a new match", () => {
  const row = {
    ...calendarMatch,
    away: { externalTeamId: externalTeam.id.toUpperCase() },
  };
  const preview = plan([row]);
  assert.equal(preview.rows[0].kind, "new");
  assert.match(preview.rows[0].description, /สโมสรสอง/);
  const { values } = preview.writes[0];
  assert.equal(values.awayExternalTeamId, externalTeam.id);
  assert.equal(values.awayName, externalTeam.nameTh);
  assert.equal(values.awayNameEn, externalTeam.nameEn);
  assert.equal(values.awayKind, externalTeam.kind);
  assert.equal(values.awayCountryCode, externalTeam.countryCode);
  assert.deepEqual(preview.externalTeamRevisions, [[externalTeam.id, 3]]);
});

test("preserves a saved external link on sparse updates and rejects unlinking without a replacement", () => {
  const original = legacyPersisted();
  const link = plan(
    [{ matchId: original.id, away: { externalTeamId: externalTeam.id } }],
    [original],
    [],
    [externalTeam],
  );
  assert.deepEqual(link.rows[0].changes, [
    { field: "awayExternalTeamId", before: null, after: externalTeam.nameTh },
  ]);
  assert.equal(link.writes[0].values.awayName, original.awayName);
  assert.equal(link.writes[0].values.awayNameEn, original.awayNameEn);
  const linked = { ...original, ...link.writes[0].values };

  const partial = plan(
    [{ matchId: linked.id, kickoffTime: "21:00" }],
    [linked],
    [],
    [externalTeam],
  );
  assert.equal(partial.writes[0].values.awayExternalTeamId, externalTeam.id);
  assert.equal(partial.writes[0].values.awayNameEn, linked.awayNameEn);

  const unlink = plan(
    [{ matchId: linked.id, away: { externalTeamId: null } }],
    [linked],
    [],
    [externalTeam],
  );
  assert.deepEqual(unlink.writes, []);
  assert.equal(unlink.rows[0].field, "away");
  assert.equal(
    unlink.rows[0].error,
    thaiFootballImportMessages.teamLinkRequired,
  );
});

test("rejects unknown external teams and incompatible team fields", () => {
  const club = {
    id: "2c422586-8fe6-4be6-ad88-7a9b3d00b9fb",
    slug: "thai-league-club",
    nameTh: "สโมสรไทยลีก",
    nameEn: "Thai League Club",
  };
  const original = persisted();
  const preview = plan(
    [
      { ...calendarMatch, away: { externalTeamId: "invalid" } },
      { ...calendarMatch, away: { externalTeamId: club.id } },
      {
        ...calendarMatch,
        away: { externalTeamId: externalTeam.id, countryCode: "th" },
      },
      {
        ...calendarMatch,
        away: { externalTeamId: externalTeam.id, clubSlug: club.slug },
      },
      {
        matchId: original.id,
        away: { externalTeamId: externalTeam.id, kind: "national" },
      },
    ],
    [original],
    [homeClub, club],
    [externalTeam],
  );
  assert.equal(preview.writes.length, 0);
  assert.deepEqual(
    preview.rows.map(({ field }) => field),
    [
      "away.externalTeamId",
      "away.externalTeamId",
      "away.countryCode",
      "away.clubSlug",
      "away.kind",
    ],
  );
});

test("matches a selected external team to older fixtures using full-name aliases", () => {
  const original = legacyPersisted();
  const preview = plan(
    [
      {
        ...legacyCalendarMatch,
        sourceKey: "other-provider:match-1",
        away: { externalTeamId: externalTeam.id },
      },
    ],
    [original],
    [],
    [externalTeam],
  );
  assert.equal(preview.rows[0].kind, "issue");
  assert.equal(preview.rows[0].candidates?.[0].id, original.id);
});

test("requires an existing team identity on both sides of a new fixture", () => {
  const preview = plan([
    legacyCalendarMatch,
    { ...calendarMatch, away: legacyCalendarMatch.away },
  ]);
  assert.equal(preview.writes.length, 0);
  assert.deepEqual(
    preview.rows.map(({ field, error }) => [field, error]),
    [
      ["home", thaiFootballImportMessages.teamLinkRequired],
      ["away", thaiFootballImportMessages.teamLinkRequired],
    ],
  );
});

test("rejects selection of an external team with a blank short name in either language", () => {
  for (const shortNames of [{ shortNameTh: " " }, { shortNameEn: null }]) {
    const preview = plan(
      [calendarMatch],
      [],
      [homeClub],
      [{ ...externalTeam, ...shortNames }],
    );
    assert.equal(preview.writes.length, 0);
    assert.equal(preview.rows[0].field, "away.externalTeamId");
    assert.equal(
      preview.rows[0].error,
      thaiFootballImportMessages.shortNamesRequired,
    );
  }
});

test("allows unchanged legacy teams but requires a link when an imported team changes", () => {
  const before = legacyPersisted();
  const keep = plan(
    [
      {
        matchId: before.id,
        kickoffTime: "20:00",
        home: legacyCalendarMatch.home,
        away: legacyCalendarMatch.away,
      },
    ],
    [before],
  );
  assert.equal(keep.writes[0].values.awayExternalTeamId, null);
  const changed = plan(
    [{ matchId: before.id, away: { nameEn: "Another Club" } }],
    [before],
  );
  assert.equal(changed.writes.length, 0);
  assert.equal(changed.rows[0].field, "away");
  assert.equal(
    changed.rows[0].error,
    thaiFootballImportMessages.teamLinkRequired,
  );
});
