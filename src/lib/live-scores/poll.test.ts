import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { fixtureKey, type LiveScore } from "./model.ts";
import { createScorePoll } from "./poll.ts";
import { aliasesFor, teamAlias } from "./team-identity.test-support.ts";
import { withRequestTimeout } from "./request-signal.ts";
import {
  defaultProviders,
  liveProviders,
  orderedProviders,
} from "./sources.ts";

const fixture = {
  id: "match-a",
  kickoffAt: new Date(Date.now() - 20 * 60_000).toISOString(),
  status: "scheduled",
  competition: "Thai League 1",
  homeName: "Buriram United",
  awayName: "Port FC",
  homeThai: "บุรีรัมย์ ยูไนเต็ด",
  awayThai: "การท่าเรือ เอฟซี",
  teamAliases: { home: [], away: [teamAlias("365scores", "Thai Port FC")] },
};

test("only requests enabled sources in priority order and stops after a verified score", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    calls.push(url.hostname);
    if (url.hostname !== "webws.365scores.com")
      return new Response(null, { status: 503 });
    return Response.json({
      games: [
        {
          competitionId: 475,
          startTime: fixture.kickoffAt,
          statusText: "1st Half",
          gameTime: 20,
          homeCompetitor: { name: "Buriram United", score: 1 },
          awayCompetitor: { name: "Thai Port FC", score: 0 },
        },
      ],
    });
  });
  const run = (keys: string[]) =>
    createScorePoll(
      orderedProviders(keys),
      new AbortController().signal,
      Date.now(),
    )({ ...fixture });
  assert.equal((await run([])).score, undefined);
  assert.deepEqual(calls, []);
  assert.equal(
    (await run(["flashscore", "365scores", "thscore"])).score?.source,
    "365scores",
  );
  assert.deepEqual(calls, ["th.thscore.today", "webws.365scores.com"]);
  calls.length = 0;
  await run(defaultProviders);
  assert.deepEqual([...new Set(calls)], ["sportscore.com", "th.thscore.today"]);
  assert.deepEqual(orderedProviders([...liveProviders].reverse()), [
    ...liveProviders,
  ]);
});

test("drops a running score that expires while the fallback is pending", async (t) => {
  const start = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const match = {
    id: "synthetic",
    home: fixture.homeName,
    away: fixture.awayName,
    time: fixture.kickoffAt,
    competition: fixture.competition,
    url: "/football/match/buriram-united-vs-port-fc/synthetic/",
    status: "live",
    status_text: "1st half",
    live_minute: 18,
    home_score: 1,
    away_score: 0,
  };
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    if (url.hostname === "sportscore.com")
      return Response.json({
        sport: "football",
        updated: new Date(start - 118_000).toISOString(),
        matches: [match],
        match,
      });
    t.mock.timers.tick(5_000);
    return new Response(null, { status: 503 });
  });
  const result = await createScorePoll(
    defaultProviders,
    new AbortController().signal,
    start,
  )({ ...fixture });
  assert.equal(result.observations.length, 1);
  assert.ok(Date.now() - result.observations[0].observedAt >= 120_000);
  assert.equal(result.score, undefined);
});

function omitSignalMethod(t: TestContext, name: "any" | "timeout") {
  const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, name);
  assert.ok(descriptor);
  Object.defineProperty(AbortSignal, name, { value: undefined });
  t.after(() => {
    Object.defineProperty(AbortSignal, name, descriptor);
  });
}

test("without AbortSignal.timeout cancellation reaches nested requests and clears timers", (t) => {
  omitSignalMethod(t, "timeout");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const clear = t.mock.method(globalThis, "clearTimeout");
  const controller = new AbortController();
  const deadline = withRequestTimeout(controller.signal, 12000);
  const request = withRequestTimeout(deadline, 8000);
  controller.abort();
  assert.equal(clear.mock.callCount(), 2);
  assert.equal(request.reason, controller.signal.reason);
  assert.equal(
    withRequestTimeout(deadline, 100).reason,
    controller.signal.reason,
  );
});

test("without AbortSignal.any a slow provider can time out before the poll", async (t) => {
  omitSignalMethod(t, "any");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const controller = new AbortController();
  const requests: AbortSignal[] = [];
  t.mock.method(globalThis, "fetch", async (_url: URL, init: RequestInit) => {
    const signal = init.signal!;
    requests.push(signal);
    if (requests.length === 1) {
      t.mock.timers.tick(8000);
      throw signal.reason;
    }
    return new Response(null, { status: 503 });
  });
  const poll = createScorePoll(
    ["sportscore", "thscore"],
    controller.signal,
    Date.now(),
  );
  const result = await poll({ ...fixture });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].reason.name, "TimeoutError");
  assert.equal(result.providers.sportscore?.[0].reason, "timeout");
  assert.equal(requests[1].aborted, false);
  t.mock.timers.tick(4000);
  assert.equal(requests[1].reason.name, "TimeoutError");
  assert.equal(controller.signal.aborted, false);
});

test("a cancelled poll cannot start new fallback requests", async (t) => {
  const controller = new AbortController();
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    calls.push(url.hostname);
    controller.abort();
    throw new Error("offline");
  });
  const poll = createScorePoll(liveProviders, controller.signal, Date.now());
  assert.equal((await poll({ ...fixture })).score, undefined);
  assert.deepEqual(calls, ["sportscore.com"]);
});

test("HalaScore remains off by default and reads only a matching same-origin Cup report after opt-in", async (t) => {
  const cup = { ...fixture, competition: "Thai League Cup" };
  const locationDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "location",
  );
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "https://ppthaileague.test" },
  });
  t.after(() => {
    if (locationDescriptor)
      Object.defineProperty(globalThis, "location", locationDescriptor);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const requests: string[] = [];
  let responseKey = fixtureKey(cup);
  t.mock.method(globalThis, "fetch", (url: URL) => {
    requests.push(url.href);
    if (url.origin !== globalThis.location.origin)
      return new Response(null, { status: 503 });
    return Response.json({
      [responseKey]: {
        source: "halascore",
        phase: "live",
        home: 1,
        away: 0,
        observedAt: Date.now(),
        minute: 20,
      },
    });
  });
  const poll = (enabled = defaultProviders) =>
    createScorePoll(enabled, new AbortController().signal, Date.now())(cup);
  assert.equal((await poll()).score, undefined);
  assert.equal(
    requests.some((url) => url.includes("halascore")),
    false,
  );
  requests.length = 0;
  assert.equal((await poll(["halascore"])).score?.source, "halascore");
  assert.deepEqual(requests, [
    "https://ppthaileague.test/api/live-scores/halascore",
  ]);
  responseKey = fixtureKey({ ...cup, kickoffAt: "2025-12-01T00:00:00Z" });
  assert.equal((await poll(["halascore"])).score, undefined);
});

test("confirms League Cup extra time while the primary still reports second-half stoppage", async (t) => {
  const now = Date.parse("2020-12-05T13:15:00Z");
  t.mock.timers.enable({ apis: ["Date"], now });
  const cup = {
    ...fixture,
    kickoffAt: "2020-12-05T11:30:00Z",
    competition: "Thai League Cup",
  };
  const primary = {
    id: "verified",
    home: "Buriram United",
    away: "Port FC",
    time: cup.kickoffAt,
    competition: cup.competition,
    url: "/football/match/buriram-united-vs-port-fc/verified/",
    status: "live",
    status_text: "2nd half",
    live_minute: "90+",
    home_score: 2,
    away_score: 2,
    incidents: [{ type: "Goal", is_goal: true, home_score: 2, away_score: 2 }],
  };
  let explanation = ";|;|;|90,2-2;;3,2-2;;";
  let phase = 4;
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    calls.push(url.hostname);
    if (url.hostname === "www.fotmob.com") {
      const fixtureData = {
        home: { name: "Buriram United" },
        away: { name: "Port FC" },
        status: {
          utcTime: cup.kickoffAt,
          scoreStr: "2 - 2",
          started: true,
          cancelled: false,
          ongoing: true,
          finished: false,
          halfs: {
            firstHalfStarted: "05.12.2020 12:30:02",
            firstExtraHalfStarted: "05.12.2020 14:10:00",
          },
          liveTime: { short: "95′", long: "94:59", basePeriod: 105 },
        },
      };
      const data = {
        props: { pageProps: { fixtures: { allMatches: [fixtureData] } } },
      };
      return new Response(
        `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`,
      );
    }
    return url.hostname === "sportscore.com"
      ? Response.json({
          sport: "football",
          updated: "2020-12-05T13:14:59Z",
          matches: [primary],
          match: primary,
        })
      : new Response(
          [
            'var lastCreateTime_bfIndex="2020-12-05 21:14:58";',
            "B[50]=[1119,'THA LC','Thailand League Cup'];",
            `A[1]=[123,50,12,34,'บุรีรัมย์ ยูไนเต็ด','การท่าเรือ เอฟซี','2020-12-05 11:30:00','2020-12-05 12:30:00',${phase},2,2,,,0,0,0,0,'T1','T1',,'',,'',100,'${explanation}',0];`,
          ].join("\n"),
        );
  });
  const check = (enabled = defaultProviders) =>
    createScorePoll(
      enabled,
      new AbortController().signal,
      Date.now(),
    )({ ...cup });
  const extraTime = (await check()).score;
  assert.deepEqual(
    [extraTime?.phase, extraTime?.home, extraTime?.away, extraTime?.minute],
    ["extra-time", 2, 2, undefined],
  );
  assert.equal(extraTime?.phaseSource, "thscore");

  explanation = "90,2-2;;3,2-3;;";
  const extraGoal = (await check()).score;
  assert.deepEqual(
    [extraGoal?.phase, extraGoal?.home, extraGoal?.away],
    ["extra-time", 2, 3],
  );

  for (explanation of ["", "90,2-2;;3,1-2;;", "90,2-2;4-4;3,2-2;;"]) {
    assert.equal((await check()).score?.phase, "second-half");
  }
  phase = 3;
  assert.equal((await check()).score?.phase, "second-half");
  calls.length = 0;
  assert.equal((await check(["sportscore"])).score?.phase, "second-half");
  assert.deepEqual(calls, ["sportscore.com", "sportscore.com"]);

  primary.status_text = "Extra time";
  primary.home_score = primary.away_score = 4;
  phase = 4;
  explanation = "90,2-2;;3,2-2;;";
  const corrected = await check();
  assert.equal(corrected.providers.sportscore?.at(-1)?.reason, "invalid-score");
  assert.deepEqual(
    [corrected.score?.phase, corrected.score?.home, corrected.score?.away],
    ["extra-time", 2, 2],
  );
  primary.home_score = primary.away_score = 2;
  assert.equal((await check()).score?.source, "sportscore");
  primary.live_minute = "ET";
  const timed = (await check(["sportscore", "thscore", "fotmob"])).score;
  assert.deepEqual(
    [timed?.source, timed?.phase, timed?.minute],
    ["sportscore", "extra-time", 95],
  );

  primary.status_text = "Penalty shootout";
  primary.live_minute = "PEN";
  primary.home_score = 8;
  primary.away_score = 9;
  primary.incidents.push({
    type: "Penalty shootout goal",
    is_goal: true,
    home_score: 3,
    away_score: 3,
  });
  phase = 5;
  explanation = "90,2-2;;2,2-2;5-5;";
  const shootout = (await check()).score;
  assert.deepEqual(
    [
      shootout?.source,
      shootout?.phase,
      shootout?.home,
      shootout?.away,
      shootout?.homePens,
      shootout?.awayPens,
    ],
    ["thscore", "penalties", 2, 2, 5, 5],
  );

  explanation = "90,2-2;;2,2-2;5-2;";
  assert.equal((await check()).score?.source, "sportscore");

  phase = -1;
  explanation = "90,2-2;;1,2-2;5-6;2";
  const final = (await check()).score;
  assert.deepEqual(
    [final?.phase, final?.homePens, final?.awayPens],
    ["finished", 5, 6],
  );
  primary.status = "finished";
  primary.status_text = "Finished";
  assert.equal((await check(["sportscore"])).score, undefined);
});

test("keeps a League Cup match in play when SportScore reports full time early or Thscore still confirms play", async (t) => {
  const cup = {
    ...fixture,
    kickoffAt: "2020-12-05T11:00:00.000Z",
    competition: "Thai League Cup",
  };
  const primary = {
    id: "verified",
    home: cup.homeName,
    away: cup.awayName,
    time: cup.kickoffAt,
    competition: cup.competition,
    url: "/football/match/buriram-united-vs-port-fc/verified/",
    status: "finished",
    status_text: "Finished",
    home_score: 0,
    away_score: 1,
    incidents: [{ type: "Goal", is_goal: true, home_score: 0, away_score: 1 }],
  };
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2020-12-05T11:56:00Z"),
  });
  let phase = 2;
  let stale = false;
  t.mock.method(globalThis, "fetch", (url: URL) => {
    if (url.hostname === "sportscore.com")
      return Response.json({
        sport: "football",
        updated: new Date().toISOString(),
        matches: [primary],
        match: primary,
      });
    const created = new Date(Date.now() + 8 * 3_600_000 - (stale ? 180_000 : 0))
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
    return new Response(
      [
        `var lastCreateTime_bfIndex="${created}";`,
        "B[50]=[1119,'THA LC','Thailand League Cup'];",
        `A[1]=[123,50,12,34,'บุรีรัมย์ ยูไนเต็ด','การท่าเรือ เอฟซี','2020-12-05 11:00:00','${phase === 2 ? "" : "2020-12-05 12:00:00"}',${phase},0,1,,,0,0];`,
      ].join("\n"),
    );
  });
  const read = () =>
    createScorePoll(
      defaultProviders,
      new AbortController().signal,
      Date.now(),
    )(cup);
  assert.equal((await read()).score?.phase, "halftime");

  t.mock.timers.setTime(Date.parse("2020-12-05T12:34:00Z"));
  phase = 3;
  assert.equal((await read()).score?.phase, "second-half");
  stale = true;
  assert.equal((await read()).score?.phase, "finished");
});

test("advances a verified Cup shootout with Flashscore kicks and preserves the match score", async (t) => {
  const now = Date.parse("2026-12-09T13:48:45Z");
  t.mock.timers.enable({ apis: ["Date"], now });
  const cup = {
    ...fixture,
    competition: "Thai League Cup",
    kickoffAt: "2026-12-09T11:00:00.000Z",
    homeName: "Songkhla FC",
    awayName: "Pattani FC",
    teamAliases: aliasesFor("flashscore", "Songkhla", "Pattani"),
    homeThai: "สงขลา เอฟซี",
    awayThai: "ปัตตานี เอฟซี",
  };
  let kicks = "5-4";
  t.mock.method(globalThis, "fetch", (url: URL) => {
    if (url.hostname === "th.thscore.today")
      return new Response(
        [
          'var lastCreateTime_bfIndex="2026-12-09 21:48:42";',
          "B[50]=[1119,'THA LC','Thailand League Cup'];",
          "A[1]=[234,50,12,34,'สงขลา เอฟซี','ปัตตานี','2026-12-09 11:00:00','',-1,0,0,,,0,0,0,0,'A','B',,'',,'',100,'90,0-0;;2,0-0;0-0;',0];",
        ].join("\n"),
      );
    if (url.pathname === "/")
      return new Response(
        '<h4>THAILAND: League Cup</h4><span>Penalties</span>Songkhla - Pattani <a href="/match/EoW1onVp/">0-0</a><br />',
      );
    return new Response(
      `<title>SON 0-0 PAT | Songkhla - Pattani</title><div class="detail">09.12.2026 12:00</div><div id="detail-tab-content"><h4>Penalties: <b>${kicks}</b></h4></div></body>`,
    );
  });
  const read = (previous?: LiveScore) =>
    createScorePoll(
      ["thscore", "flashscore"],
      new AbortController().signal,
      now,
    )(cup, previous);
  const { score } = await read();
  assert.deepEqual(
    [score?.phase, score?.home, score?.away, score?.homePens, score?.awayPens],
    ["penalties", 0, 0, 5, 4],
  );
  assert.deepEqual(score?.sources, ["thscore", "flashscore"]);
  kicks = "4-4";
  assert.equal((await read(score)).score?.homePens, 5);
});
