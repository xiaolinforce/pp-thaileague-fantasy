import assert from "node:assert/strict";
import test from "node:test";
import { matchPublishedTeams, sportScoreLookupSlugs } from "./team-identity.ts";
import { teamAlias } from "./team-identity.test-support.ts";

const fixture = {
  homeName: "Kanchanaburi Power FC",
  awayName: "Muangthong United",
  homeThai: "พลังกาญจน์ เอฟซี",
  awayThai: "เมืองทอง ยูไนเต็ด",
  teamAliases: {
    home: [
      { ...teamAlias("thscore", "ดีพี กาญจนบุรี"), providerTeamId: "50214" },
      teamAlias("sportscore", "Kanchanaburi Power", "kanchanaburi-power-fc"),
    ],
    away: [
      { ...teamAlias("thscore", "เมืองทอง ยูไนเต็ด"), providerTeamId: "9946" },
    ],
  },
};

test("checks native team IDs and rejects conflicting or ambiguous sides", () => {
  const check = (
    home: { name: string; id: number },
    away = {
      name: fixture.awayThai,
      id: 9946,
    },
  ) => matchPublishedTeams(fixture, "thscore", home, away);
  assert.ok(check({ name: "ดีพี กาญจนบุรี", id: 50214 }));
  assert.ok(check({ name: "ชื่อใหม่จากผู้ให้บริการ", id: 50214 }));
  assert.equal(check({ name: "ดีพี กาญจนบุรี", id: 99999 }), false);
  assert.equal(check({ name: "เมืองทอง ยูไนเต็ด", id: 50214 }), false);
  assert.equal(check({ name: "ดีพี กาญจนบุรี", id: 9946 }), false);
  assert.equal(
    matchPublishedTeams(
      {
        ...fixture,
        awayThai: "ดีพี กาญจนบุรี",
      },
      "thscore",
      { name: "ดีพี กาญจนบุรี" },
      { name: "เมืองทอง ยูไนเต็ด" },
    ),
    false,
  );
});

test("uses aliases for their own provider and keeps request slugs separate", () => {
  const home = { name: "Kanchanaburi Power" };
  const away = { name: "Muangthong Utd" };
  assert.ok(matchPublishedTeams(fixture, "sportscore", home, away));
  assert.equal(matchPublishedTeams(fixture, "flashscore", home, away), false);
  assert.deepEqual(sportScoreLookupSlugs(fixture), [
    "kanchanaburi-power-fc",
    "muangthong-united",
  ]);
});
