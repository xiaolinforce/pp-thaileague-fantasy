import assert from "node:assert/strict";
import test from "node:test";
import { inspectFixtureScores } from "./inspection.ts";
import { type ProviderFixture } from "./providers.ts";

const fixture: ProviderFixture = {
  id: "match-1",
  status: "scheduled",
  kickoffAt: "2026-12-17T11:00:00Z",
  competition: "Thai League 1",
  homeName: "Home FC",
  awayName: "Away United",
};
const sportScoreRow = {
  id: "a1b2c3",
  competition: fixture.competition,
  time: fixture.kickoffAt,
  home: fixture.homeName,
  away: fixture.awayName,
  status: "live",
  status_text: "1st half",
  live_minute: "30",
  home_score: "1",
  away_score: "0",
  url: "/football/match/home-fc-vs-away-united/a1b2c3/",
};

test("checks enabled feeds independently and flags disagreement only between usable scores", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-17T11:30:30Z"));
  let updated = "2026-12-17T11:30:00Z";
  t.mock.method(globalThis, "fetch", (url: URL) => {
    if (url.hostname === "sportscore.com")
      return Response.json({
        sport: "football",
        updated,
        matches: [sportScoreRow],
        match: sportScoreRow,
      });
    assert.equal(url.hostname, "webws.365scores.com");
    return Response.json({
      games: [
        {
          competitionId: 475,
          startTime: fixture.kickoffAt,
          homeCompetitor: { name: fixture.homeName, score: 2 },
          awayCompetitor: { name: fixture.awayName, score: 0 },
          statusText: "1st Half",
          gameTime: 30,
        },
      ],
    });
  });

  const fresh = await inspectFixtureScores(fixture, [
    "sportscore",
    "365scores",
  ]);
  assert.equal(fresh.scoresDiffer, true);
  assert.deepEqual(
    fresh.feeds.map(({ reason }) => reason),
    [
      "score-reported",
      "disabled",
      "score-reported",
      "disabled",
      "disabled",
      "disabled",
      "disabled",
    ],
  );

  updated = "2026-12-17T11:28:00Z";
  const older = await inspectFixtureScores({ ...fixture }, [
    "sportscore",
    "365scores",
  ]);
  assert.equal(older.scoresDiffer, false);
  assert.equal(older.feeds[0].reason, "stale-data");
  assert.equal(older.feeds[0].score?.home, 1);
});

test("reports a likely alias and skips unsupported cup feeds without requesting them", async (t) => {
  const cupFixture = { ...fixture, competition: "Thai FA Cup" };
  const row = {
    ...sportScoreRow,
    competition: cupFixture.competition,
    away: "Away FC",
  };
  let calls = 0;
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.hostname, "sportscore.com");
    calls++;
    return Response.json({ sport: "football", matches: [row] });
  });
  const result = await inspectFixtureScores(cupFixture, [
    "sportscore",
    "thscore",
    "flashscore",
  ]);
  assert.equal(calls, 2);
  assert.deepEqual(
    result.feeds.map(({ reason }) => reason),
    [
      "team-mismatch",
      "unsupported-competition",
      "disabled",
      "unsupported-competition",
      "disabled",
      "disabled",
      "disabled",
    ],
  );
  assert.equal(result.feeds[0].match?.away, "Away FC");
  assert.equal(result.feeds[0].score, undefined);
});
