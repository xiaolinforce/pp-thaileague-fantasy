import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { footballFlagCodes } from "../../src/lib/football-flags";
import {
  indexFootballClubs,
  nationalTeamFlagCode,
} from "../../src/lib/football-team-identity";
import {
  externalTeamShortNamesRequired,
  parseExternalTeamShortNames,
  parseThaiFootballForm,
  requireExternalTeamShortNames,
} from "../../src/lib/thai-football-form";
import {
  adjacentThaiFootballMonth,
  isThaiFootballMonth,
} from "../../src/lib/thai-football-month";

function matchForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({
    matchDate: "2026-05-24",
    kickoffTime: "19:00",
    status: "finished",
    competition: "ไทยลีก 2",
    homeKind: "club",
    homeCountryCode: "th",
    homeName: "ปัตตานี เอฟซี",
    awayKind: "club",
    awayCountryCode: "th",
    awayNameEn: "Nongbua Pitchaya",
    homeScore: "2",
    awayScore: "1",
    homePenalties: "5",
    awayPenalties: "4",
    ...overrides,
  }))
    form.set(name, value);
  return form;
}

test("accepts either team-name language and a shootout in an unequal-score second leg", () => {
  const match = parseThaiFootballForm(matchForm());
  assert.equal(match.homeNameEn, null);
  assert.equal(match.awayName, null);
  assert.equal(match.homeScore, 2);
  assert.equal(match.awayScore, 1);
  assert.equal(match.homePenalties, 5);
  assert.equal(match.awayPenalties, 4);
  assert.equal(match.highlightUrl, null);
});

test("keeps an optional highlights link alongside the source link", () => {
  const match = parseThaiFootballForm(
    matchForm({ highlightUrl: " https://www.youtube.com/watch?v=abc " }),
  );
  assert.equal(match.highlightUrl, "https://www.youtube.com/watch?v=abc");
});

test("requires both external team short names and rejects whitespace", () => {
  const valid = matchForm({
    homeShortNameTh: " สงขลา ",
    homeShortNameEn: " Songkhla ",
  });
  assert.deepEqual(
    requireExternalTeamShortNames(parseExternalTeamShortNames(valid, "home")),
    { shortNameTh: "สงขลา", shortNameEn: "Songkhla" },
  );
  const incompleteNames: Record<string, string>[] = [
    {},
    { homeShortNameTh: "สงขลา", homeShortNameEn: " \t " },
    { homeShortNameTh: "\u00a0", homeShortNameEn: "Songkhla" },
  ];
  for (const values of incompleteNames) {
    const form = matchForm(values);
    assert.throws(
      () =>
        requireExternalTeamShortNames(
          parseExternalTeamShortNames(form, "home"),
        ),
      { message: externalTeamShortNamesRequired },
    );
  }
});

test("rejects incomplete results, invalid dates, and mismatched club links", () => {
  const rejected: Record<string, string>[] = [
    { awayPenalties: "" },
    { homePenalties: "4" },
    { status: "scheduled" },
    { matchDate: "2026-02-30" },
    {
      homeKind: "national",
      homeClubId: "11111111-1111-1111-1111-111111111111",
    },
    { sourceUrl: "javascript:alert(1)" },
    { highlightUrl: "javascript:alert(1)" },
    { highlightUrl: "https://user:pass@example.org/clip" },
  ];
  for (const override of rejected) {
    assert.throws(() => parseThaiFootballForm(matchForm(override)));
  }
});

test("bundles a circular flag for every country selectable in the editor", () => {
  assert.ok(footballFlagCodes.includes("gb-sct"));
  assert.ok(footballFlagCodes.includes("th"));
  for (const code of footballFlagCodes)
    assert.ok(existsSync(`public/flags/${code}.svg`), code);
});

test("resolves historical club names and season-entry variants without matching a different club", () => {
  const clubs = indexFootballClubs([
    {
      id: "1",
      slug: "true-bangkok-united",
      nameTh: "ทรู แบงค็อก ยูไนเต็ด",
      nameEn: "True Bangkok United",
      displayNameTh: "ทรู แบงค็อก ยูไนเต็ด",
      displayNameEn: "Bangkok United",
    },
    {
      id: "2",
      slug: "port-fc",
      nameTh: "การท่าเรือ เอฟซี",
      nameEn: "Port FC",
      displayNameTh: null,
      displayNameEn: null,
    },
  ]);

  assert.equal(clubs.find(null, "Bangkok Utd.")?.id, "1");
  assert.equal(clubs.find("การท่าเรือ", null)?.id, "2");
  assert.equal(clubs.find("ทรู แบงค็อก ยูไนเต็ด", "Port F.C."), undefined);
  assert.equal(clubs.find("บางกอก เอฟซี", "Bangkok FC"), undefined);
});

test("resolves national flags from country names without tagging similarly named clubs", () => {
  for (const [th, en, code] of [
    ["เกาหลีใต้", "Korea Republic", "kr"],
    ["ไชนีสไทเป", "Chinese Taipei", "tw"],
    ["", "China PR", "cn"],
    ["ไทย", "Thailand", "th"],
    ["ญี่ปุ่น", "Japan", "jp"],
    ["", "Northern Ireland", "gb-nir"],
  ]) {
    assert.equal(nationalTeamFlagCode({ th, en }), code);
  }
  assert.equal(nationalTeamFlagCode({ th: "ไทย", en: "Japan" }), null);
  assert.equal(
    nationalTeamFlagCode({ th: "บางกอก เอฟซี", en: "Bangkok FC" }),
    null,
  );
});

test("month navigation crosses years and handles invalid calendar entries", () => {
  assert.equal(adjacentThaiFootballMonth("2026-12", 1), "2027-01");
  assert.equal(adjacentThaiFootballMonth("2026-01", -1), "2025-12");
  assert.equal(adjacentThaiFootballMonth("0001-01", -1), null);
  assert.equal(isThaiFootballMonth("2026-13"), false);
});
