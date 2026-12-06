import assert from "node:assert/strict";
import test from "node:test";
import { read365Scores, readFlashscore } from "./extra-scores.ts";
import type { ProviderFixture } from "./providers.ts";

const fixture: ProviderFixture = {
  id: "sample",
  homeName: "Singha Chiangrai United",
  awayName: "Ayutthaya United",
  kickoffAt: "2020-12-05T11:00:00Z",
  competition: "Thai League 1",
  status: "scheduled",
};
const game = {
  competitionId: 475,
  startTime: "2020-12-05T18:00:00+07:00",
  homeCompetitor: { name: "Chiangrai United", score: 2 },
  awayCompetitor: { name: "Ayutthaya FC", score: 1 },
  statusText: "2nd Half",
  gameTime: 71,
};
const signal = () => new AbortController().signal;

test("365Scores shares the T1 request, checks the original kickoff and keeps home/away order", async (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    requests.push(url.href);
    return Response.json({ games: [game] });
  });
  const batch = signal();
  const score = await read365Scores(fixture, batch);
  assert.deepEqual(
    [score?.source, score?.home, score?.away, score?.phase, score?.minute],
    ["365scores", 2, 1, "second-half", 71],
  );
  assert.equal(
    await read365Scores(
      { ...fixture, kickoffAt: "2020-12-05T11:30:00Z" },
      batch,
    ),
    null,
  );
  assert.equal(
    await read365Scores(
      { ...fixture, homeName: fixture.awayName, awayName: fixture.homeName },
      batch,
    ),
    null,
  );
  assert.equal(
    await read365Scores({ ...fixture, competition: "Thai League 2" }, signal()),
    null,
  );
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0]).searchParams.get("competitions"), "475");
});

test("365Scores rejects duplicates, other leagues, bad scores, clocks and inactive matches", async (t) => {
  let games: unknown[] = [];
  t.mock.method(globalThis, "fetch", () => Response.json({ games }));
  for (games of [
    [game, game],
    [{ ...game, competitionId: 999 }],
    [{ ...game, homeCompetitor: { ...game.homeCompetitor, score: -1 } }],
    [{ ...game, gameTime: 12 }],
    [{ ...game, statusText: "Scheduled" }],
    [{ ...game, startTime: "2020-12-05T11:00:00" }],
  ]) {
    assert.equal(await read365Scores(fixture, signal()), null);
  }
});

const row = `<span class="live">72'</span>Chiangrai Utd - Ayutthaya Utd <a href="/match/Sample01/" class="live">2-1</a><br />`;
const heading =
  '<h4>THAILAND: Thai League 1 <a href="/standings/">Standings</a></h4>';
function detail(status: string) {
  return `<title>CHI 2-1 AYU | Chiangrai Utd - Ayutthaya Utd</title>
    <div>Chiangrai Utd - Ayutthaya Utd <b>2-1</b> (1-1,1-0) <span>${status}</span></div>
    <div class="detail">05.12.2020 12:00</div>`;
}

test("Flashscore checks the CET detail kickoff and reuses a verified ID through full time", async (t) => {
  const match = { ...fixture };
  const paths: string[] = [];
  let status = "2nd Half - 90+4'";
  t.mock.method(globalThis, "fetch", (url: URL) => {
    paths.push(url.pathname);
    return new Response(url.pathname === "/" ? heading + row : detail(status));
  });
  const score = await readFlashscore(match, signal());
  assert.deepEqual(
    [
      score?.source,
      score?.phase,
      score?.stoppageMinute,
      score?.home,
      score?.away,
    ],
    ["flashscore", "second-half", "90+4", 2, 1],
  );
  status = "Finished";
  assert.equal((await readFlashscore(match, signal()))?.phase, "finished");
  assert.deepEqual(paths, ["/", "/match/Sample01/", "/match/Sample01/"]);
});

test("Flashscore keeps league sections separate and rejects unsafe links, changed sides and ambiguous clocks", async (t) => {
  let listing = heading + row;
  let page = detail("2nd Half - 72'");
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) => new Response(url.pathname === "/" ? listing : page),
  );
  for (listing of [
    heading + row + row,
    heading + "<h4>THAILAND: Thai League 2</h4>" + row,
    heading + row.replace("/match/", "https://example.test/match/"),
  ]) {
    assert.equal(await readFlashscore({ ...fixture }, signal()), null);
  }
  listing = heading + row;
  for (page of [
    detail("Postponed"),
    detail("1st Half - 90+3'"),
    detail("2nd Half - 72'").replace("12:00", "12:30"),
    detail("2nd Half - 72'").replace("Chiangrai Utd", "Another Utd"),
  ]) {
    assert.equal(await readFlashscore({ ...fixture }, signal()), null);
  }
});

test("Flashscore accepts T2 aliases and summer kickoff only in the correct local time", async (t) => {
  const match = {
    ...fixture,
    competition: "Thai League 2",
    homeName: "Muangthong United",
    awayName: "Khon Kaen United",
    kickoffAt: "2020-07-05T11:00:00Z",
  };
  t.mock.method(globalThis, "fetch", (url: URL) => {
    const body =
      url.pathname === "/"
        ? heading.replace("League 1", "League 2") + row
        : detail("1st Half - 31'").replace(
            "05.12.2020 12:00",
            "05.07.2020 13:00",
          );
    return new Response(
      body
        .replaceAll("Chiangrai Utd", "Muang Thong Utd")
        .replaceAll("Ayutthaya Utd", "Khonkaen Utd."),
    );
  });
  assert.equal((await readFlashscore(match, signal()))?.minute, 31);
});
