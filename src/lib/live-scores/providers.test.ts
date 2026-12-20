import assert from "node:assert/strict";
import test from "node:test";
import type { InspectProviderMatch } from "./inspection-evidence.ts";
import {
  readSportScore,
  readThscore,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers.ts";
import { aliasesFor, teamAlias } from "./team-identity.test-support.ts";

const fixture: ProviderFixture = {
  id: "schedule-123",
  kickoffAt: "2020-12-05T11:30:00Z",
  status: "scheduled",
  homeName: "MAHASARAKHAM CC FC",
  awayName: "Police Tero FC",
  competition: "Thai League 2",
  organizerMatchId: "37775",
  organizerTournamentId: "226",
  teamAliases: {
    home: [
      teamAlias("sportscore", "Mahasarakham SBT FC", "mahasarakham-sbt-fc"),
    ],
    away: [teamAlias("sportscore", "BEC Tero Sasana", "bec-tero-sasana")],
  },
};
const published = "2020-12-05T12:00:00Z";
const row = {
  home: "Mahasarakham SBT FC",
  away: "BEC Tero Sasana",
  time: fixture.kickoffAt,
  competition: "Thai League 2",
  url: "/football/match/mahasarakham-sbt-fc-vs-bec-tero-sasana/123abc/",
  status: "live",
  status_text: "1st half",
  home_score: "1",
  away_score: "0",
  live_minute: "30",
};
const thaiFixture = {
  ...fixture,
  homeThai: "เมืองทอง ยูไนเต็ด",
  awayThai: "ขอนแก่น ยูไนเต็ด",
};
const league = "B[7]=[1048,'THA L2','Thai League 2'];";
const game =
  "A[1]=[123,7,12,34,'เมืองทอง ยูไนเต็ด','ขอนแก่น ยูไนเต็ด','2020-12-05 11:30:00','2020-12-05 12:30:00',3,2,1,0,0];";
const snapshot = (rows: string, competition = league) =>
  new Response(
    [
      'var lastCreateTime_bfIndex="2020-12-05 20:35:00";',
      rows,
      competition,
    ].join("\r\n"),
  );

test("discovers a T2 fixture using both club identities, then polls its exact match ID", async (t) => {
  const calls: string[] = [];
  const match = { ...fixture };
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    calls.push(url.href);
    assert.equal(init.credentials, "omit");
    assert.equal(init.referrerPolicy, "no-referrer");
    assert.equal(init.redirect, "error");
    return Response.json({
      sport: "football",
      updated: published,
      ...(url.pathname.endsWith("/team/")
        ? { matches: [row] }
        : {
            match: {
              ...row,
              id: "123abc",
              status_text: calls.length === 2 ? "1st half" : "2nd half",
            },
          }),
    });
  });
  const first = await readSportScore(match, new AbortController().signal);
  const second = await readSportScore(match, new AbortController().signal);
  assert.deepEqual(first, {
    source: "sportscore",
    phase: "live",
    home: 1,
    away: 0,
    minute: 30,
    observedAt: Date.parse(published),
  });
  assert.equal(second?.phase, "second-half");
  assert.equal(
    new URL(calls[0]).searchParams.get("slug"),
    "mahasarakham-sbt-fc",
  );
  assert.equal(new URL(calls[1]).searchParams.get("id"), "123abc");
});

test("SportScore inspection verifies a scheduled fixture and reports anchored name candidates", async (t) => {
  const scheduled = { ...row, status: "upcoming", status_text: "Not started" };
  let listing: unknown[] = [scheduled];
  t.mock.method(globalThis, "fetch", (url: URL) =>
    Response.json({
      sport: "football",
      updated: published,
      ...(url.pathname.endsWith("/team/")
        ? { matches: listing }
        : { match: { ...scheduled, id: "123abc" } }),
    }),
  );
  const evidence: Parameters<InspectProviderMatch>[0][] = [];
  const inspect = () =>
    readSportScore(
      { ...fixture },
      new AbortController().signal,
      undefined,
      (match) => evidence.push(match),
    );
  const expected = {
    home: row.home,
    away: row.away,
    kickoffAt: Date.parse(fixture.kickoffAt!),
    observedAt: Date.parse(published),
    status: "scheduled",
  };
  assert.equal(await inspect(), null);
  assert.deepEqual(evidence.splice(0), [expected]);

  const candidate = { ...scheduled, away: "Police FC" };
  listing = [
    candidate,
    { ...candidate, time: "2020-12-05T11:31:00Z" },
    { ...candidate, competition: "Thai League 1" },
    { ...candidate, home: "Bangkok FC" },
  ];
  assert.equal(await inspect(), null);
  assert.deepEqual(
    [...new Set(evidence.map((match) => match.away))],
    [candidate.away],
  );
  for (const match of evidence)
    assert.deepEqual(match, {
      ...expected,
      away: candidate.away,
      teamMismatch: true,
    });
});

test("SportScore inspects a match listed under a different competition without accepting its score", async (t) => {
  const other = { ...row, competition: "Unmapped Cup" };
  let listing = [other];
  const lookups: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    lookups.push(url.pathname);
    return Response.json({
      sport: "football",
      updated: published,
      ...(url.pathname.endsWith("/team/")
        ? { matches: listing }
        : { match: { ...other, id: "123abc" } }),
    });
  });

  assert.equal(
    await readSportScore({ ...fixture }, new AbortController().signal),
    null,
  );
  assert.equal(
    lookups.every((path) => path.endsWith("/team/")),
    true,
  );

  const diagnostics: ProviderDiagnostic[] = [];
  const evidence: Parameters<InspectProviderMatch>[0][] = [];
  const inspect = () =>
    readSportScore(
      { ...fixture },
      new AbortController().signal,
      diagnostics,
      (match) => evidence.push(match),
    );
  assert.equal(await inspect(), null);
  assert.match(lookups.at(-1) ?? "", /\/match\/$/);
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");
  assert.deepEqual(evidence.splice(0), [
    {
      home: row.home,
      away: row.away,
      kickoffAt: Date.parse(fixture.kickoffAt!),
      observedAt: Date.parse(published),
    },
  ]);

  listing = [other, { ...other, url: other.url.replace("123abc", "otherid") }];
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.at(-1)?.reason, "ambiguous-match");
  assert.deepEqual(evidence, []);
});

test("retains stoppage clocks without guessing how many minutes have passed", async (t) => {
  let clock = "90+";
  let status = "1st half";
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      sport: "football",
      updated: published,
      matches: [row],
      match: { ...row, id: "123abc", status_text: status, live_minute: clock },
    }),
  );
  for (clock of ["45+", "90+", "90+5", "105+", "120+2", "invalid"]) {
    const score = await readSportScore(
      { ...fixture },
      new AbortController().signal,
    );
    assert.equal(score?.minute, undefined);
    assert.equal(
      score?.stoppageMinute,
      clock === "invalid" ? undefined : clock,
    );
  }
  clock = "51";
  for (status of ["1st half", "2nd half", "Live"]) {
    const score = await readSportScore(
      { ...fixture },
      new AbortController().signal,
    );
    assert.equal(score?.minute, 51);
    assert.equal(
      score?.stoppageMinute,
      status === "1st half" ? "45+6" : undefined,
    );
  }
});

test("reads named goals and reported cards from SportScore match detail", async (t) => {
  const goal = {
    type: "Own goal",
    time: 30,
    side: "home",
    player: " Example Player ",
    is_goal: true,
  };
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      sport: "football",
      updated: published,
      matches: [row],
      match: {
        ...row,
        id: "123abc",
        incidents: [
          goal,
          goal,
          {
            type: "Yellow card",
            time: 18,
            side: "away",
            player: "",
            is_card: true,
          },
          {
            type: "Red card",
            time: 29,
            side: "home",
            player: "Second Player",
            is_card: true,
          },
          {
            type: "Substitution",
            time: 32,
            side: "home",
            player: "Third Player",
          },
          { ...goal, type: "Goal", is_goal: false },
        ],
      },
    }),
  );
  const report = await readSportScore(
    { ...fixture },
    new AbortController().signal,
  );
  assert.equal(report?.eventsSource, "sportscore");
  assert.deepEqual(
    report?.events?.map(({ kind, detail, team, minute, player }) => [
      kind,
      detail,
      team,
      minute,
      player,
    ]),
    [
      ["goal", "own-goal", "home", "30", "Example Player"],
      ["yellow-card", undefined, "away", "18", ""],
      ["red-card", undefined, "home", "29", "Second Player"],
    ],
  );
});

test("discovers League Cup fixtures under the home clubs' SportScore slugs", async (t) => {
  const calls: string[] = [];
  const clubs = new Map([
    ["bangkok", { home: "Bangkok", away: "Buriram United" }],
    ["khonkaen-fc", { home: "Khonkaen FC", away: "Sukhothai" }],
    [
      "thap-luang-united",
      { home: "Thap Luang United", away: "True Bangkok United" },
    ],
  ]);
  let matchRow = row;
  t.mock.method(globalThis, "fetch", (url: URL) => {
    if (url.pathname.endsWith("/team/")) {
      const slug = url.searchParams.get("slug") ?? "";
      calls.push(slug);
      const sides = clubs.get(slug);
      if (!sides) return new Response(null, { status: 404 });
      matchRow = { ...row, ...sides, competition: "Thai League Cup" };
      return Response.json({ sport: "football", matches: [matchRow] });
    }
    return Response.json({
      sport: "football",
      updated: published,
      match: { ...matchRow, id: "123abc" },
    });
  });
  for (const [homeName, awayName, lookupSlug] of [
    ["Bangkok FC", "Buriram United", "bangkok"],
    ["Khon Kaen FC", "Sukhothai FC", "khonkaen-fc"],
    ["Thapluang United", "True Bangkok United", "thap-luang-united"],
  ]) {
    const providerTeams = clubs.get(lookupSlug)!;
    const score = await readSportScore(
      {
        ...fixture,
        homeName,
        awayName,
        organizerTournamentId: "231",
        teamAliases: {
          home: [teamAlias("sportscore", providerTeams.home, lookupSlug)],
          away: [teamAlias("sportscore", providerTeams.away)],
        },
      },
      new AbortController().signal,
    );
    assert.equal(score?.phase, "live");
  }
  assert.deepEqual(calls, [...clubs.keys()]);
});

test("SportScore cannot close a knockout match with a bare draw", async (t) => {
  const cup = {
    ...fixture,
    organizerTournamentId: "231",
    competition: "Thai League Cup",
  };
  const match = {
    ...row,
    competition: "Thai League Cup",
    id: "123abc",
    status: "finished",
    status_text: "Finished",
    home_score: 0,
    away_score: 0,
  };
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      sport: "football",
      updated: published,
      matches: [match],
      match,
    }),
  );
  const diagnostics: ProviderDiagnostic[] = [];
  assert.equal(
    await readSportScore(cup, new AbortController().signal, diagnostics),
    null,
  );
  assert.deepEqual(diagnostics, [{ stage: "match", reason: "invalid-score" }]);
});

test("fails closed on ambiguous identities, wrong competition, kickoff, sides, status or scores", async (t) => {
  let matches: unknown[] = [];
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      sport: "football",
      updated: published,
      matches,
      match: { ...(matches[0] as object), id: "123abc" },
    }),
  );
  for (matches of [
    [row, row],
    [{ ...row, competition: "Thai League Cup" }],
    [{ ...row, time: "2020-12-05T11:00:00Z" }],
    [{ ...row, home: row.away, away: row.home }],
    [{ ...row, home: row.home + " U21" }],
    [{ ...row, home_score: "" }],
    [{ ...row, away_score: null }],
    [{ ...row, status: "upcoming" }],
    [{ ...row, status_text: "Delayed" }],
    [{ ...row, url: "https://example.test/football/match/one/123abc/" }],
  ]) {
    assert.equal(
      await readSportScore({ ...fixture }, new AbortController().signal),
      null,
    );
  }
});

test("SportScore resolves a duplicate only when every other match is explicitly unplayed", async (t) => {
  const unplayed = {
    ...row,
    status: "upcoming",
    status_text: "Not started",
    home_score: null,
    away_score: null,
    url: row.url.replace("123abc", "placeholder"),
  };
  let matches = [unplayed, row];
  let detailId = "123abc";
  const detailLookups: (string | null)[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    if (url.pathname.endsWith("/match/"))
      detailLookups.push(url.searchParams.get("id"));
    return Response.json({
      sport: "football",
      updated: published,
      matches,
      match: { ...row, id: detailId },
    });
  });
  const read = () =>
    readSportScore({ ...fixture }, new AbortController().signal);
  assert.equal((await read())?.home, 1);
  assert.deepEqual(detailLookups, ["123abc"]);
  detailId = "placeholder";
  assert.equal(await read(), null);
  detailId = "123abc";
  for (matches of [
    [row, { ...row, url: unplayed.url }],
    [row, { ...unplayed, home_score: "0", away_score: "0" }],
    [row, { ...unplayed, status: "postponed" }],
    [unplayed, { ...unplayed, url: row.url }],
  ]) {
    assert.equal(await read(), null);
  }
  assert.deepEqual(detailLookups, ["123abc", "123abc"]);
});

test("uses away team's schedule when the home lookup misses, and shares a lookup within the same poll", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", (url: URL) => {
    calls++;
    return Response.json({
      sport: "football",
      updated: published,
      match: { ...row, id: "123abc" },
      matches: url.searchParams.get("slug") === "bec-tero-sasana" ? [row] : [],
    });
  });
  const signal = new AbortController().signal;
  const results = await Promise.all([
    readSportScore({ ...fixture }, signal),
    readSportScore({ ...fixture }, signal),
  ]);
  assert.equal(calls, 3);
  assert.deepEqual(
    results.map((r) => r?.home),
    [1, 1],
  );
});

test("shootouts use separate cumulative incident scores and reject an ambiguous final headline", async (t) => {
  let incidents: unknown[] = [
    { type: "Goal", is_goal: true, home_score: 2, away_score: 2 },
    {
      type: "Penalty shootout goal",
      is_goal: true,
      home_score: 6,
      away_score: 7,
    },
    { type: "Substitution" },
  ];
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      sport: "football",
      updated: published,
      matches: [row],
      match: {
        ...row,
        id: "123abc",
        status: "finished",
        status_text: "Finished",
        home_score: "10",
        away_score: "11",
        incidents,
      },
    }),
  );
  const read = () =>
    readSportScore({ ...fixture }, new AbortController().signal);
  const score = await read();
  assert.deepEqual(
    [score?.home, score?.away, score?.homePens, score?.awayPens],
    [2, 2, 6, 7],
  );
  incidents = incidents.slice(1);
  assert.equal(await read(), null);
  incidents = [];
  assert.equal(await read(), null);
});

test("shares one text snapshot across games and resolves league indices, aliases and half clocks", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", (url: URL, init: RequestInit) => {
    calls++;
    assert.equal(url.href, "https://th.thscore.today/gf/data/bf_th_nt.js");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    return snapshot(
      game +
        "\n" +
        game
          .replace("เมืองทอง ยูไนเต็ด", "หนองบัวลําภู")
          .replace("ขอนแก่น ยูไนเต็ด", "นครราชสีมา เอฟซี")
          .replace(",3,2,1,", ",2,0,0,"),
    );
  });
  const signal = new AbortController().signal;
  const [first, second] = await Promise.all([
    readThscore(thaiFixture, signal),
    readThscore(
      {
        ...thaiFixture,
        homeThai: "หนองบัว พิชญ เอฟซี",
        awayThai: "นครราชสีมา มาสด้า เอฟซี",
        teamAliases: aliasesFor("thscore", "หนองบัวลำภู", "นครราชสีมา เอฟซี"),
      },
      signal,
    ),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(first, {
    source: "thscore",
    phase: "second-half",
    home: 2,
    away: 1,
    minute: 51,
    observedAt: Date.parse("2020-12-05T12:35:00Z"),
  });
  assert.equal(second?.phase, "halftime");
  assert.equal(second?.minute, undefined);
});

test("Thscore formats stoppage time without changing the numerical comparison clock", async (t) => {
  let rows = game;
  t.mock.method(globalThis, "fetch", () => snapshot(rows));
  const read = () => readThscore(thaiFixture, new AbortController().signal);
  assert.equal((await read())?.stoppageMinute, undefined);
  rows = game.replace("12:30:00", "11:45:00").replace(",3,2,1,", ",1,2,1,");
  const first = await read();
  assert.deepEqual([first?.minute, first?.stoppageMinute], [51, "45+6"]);
  rows = game.replace("12:30:00", "11:48:00");
  const second = await read();
  assert.deepEqual([second?.minute, second?.stoppageMinute], [93, "90+3"]);
});

test("Thscore matches Shopee Cup teams and accepts regulation finals", async (t) => {
  const match = {
    ...thaiFixture,
    organizerTournamentId: null,
    competition: "Shopee Cup 2026/27",
    homeThai: "บอร์เนียว เอฟซี",
    awayThai: "ราชบุรี เอฟซี",
    teamAliases: aliasesFor(
      "thscore",
      "ปูซามาเนีย บอร์เนียว เอฟซี",
      "ราชบุรี มิตรผล เอฟซี",
    ),
  };
  const row = game
    .replace("เมืองทอง ยูไนเต็ด", "ปูซามาเนีย บอร์เนียว เอฟซี")
    .replace("ขอนแก่น ยูไนเต็ด", "ราชบุรี มิตรผล เอฟซี");
  let status = 3;
  let explanation = "";
  t.mock.method(globalThis, "fetch", () =>
    snapshot(
      row.replace(
        ",3,2,1,0,0];",
        "," +
          status +
          ",1,1," +
          Array(13).fill("0").join(",") +
          ",'" +
          explanation +
          "',0];",
      ),
      "B[7]=[2574,'ASEAN CC','ASEAN Club Championship'];",
    ),
  );
  const read = (fixture: ProviderFixture = match) =>
    readThscore(fixture, new AbortController().signal);
  assert.equal((await read())?.phase, "second-half");
  assert.equal(
    await read({ ...match, kickoffAt: "2020-12-05T12:30:00Z" }),
    null,
  );
  assert.equal(await read({ ...match, competition: "Thai League Cup" }), null);
  status = -1;
  const final = await read();
  assert.deepEqual(
    [final?.phase, final?.home, final?.away],
    ["finished", 1, 1],
  );
  explanation = "90,1-1;;2,1-1;2-2;";
  assert.equal(await read(), null);
});

test("Thscore identifies both alternate Thai club names for Lamphun vs PT Prachuap", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    snapshot(
      game
        .replace("เมืองทอง ยูไนเต็ด", "ลำพูน วอร์ริเออร์")
        .replace("ขอนแก่น ยูไนเต็ด", "ประจวบคีรีขันธ์ เอฟซี"),
      "B[7]=[700,'THA L1','Thai League 1'];",
    ),
  );
  const match = {
    ...thaiFixture,
    organizerTournamentId: "224",
    homeThai: "ลำพูน วอริเออร์",
    awayThai: "พีที ประจวบ เอฟซี",
    teamAliases: aliasesFor(
      "thscore",
      "ลำพูน วอร์ริเออร์",
      "ประจวบคีรีขันธ์ เอฟซี",
    ),
  };
  const signal = new AbortController().signal;
  assert.equal((await readThscore(match, signal))?.phase, "second-half");
  assert.equal(
    await readThscore(
      {
        ...match,
        awayThai: "ประจวบ",
        teamAliases: { ...match.teamAliases, away: [] },
      },
      signal,
    ),
    null,
  );
});

test("rejects ambiguous, mismatched, malformed and pre-kickoff fallback rows", async (t) => {
  let rows = game;
  t.mock.method(globalThis, "fetch", () => snapshot(rows));
  const read = () => readThscore(thaiFixture, new AbortController().signal);
  for (rows of [
    game + "\n" + game,
    game.replace(",7,", ",8,"),
    game.replace("11:30", "11:31"),
    game.replace("เมืองทอง", "เชียงใหม่"),
    game.replace(",3,2,1,", ",0,0,0,"),
    game.replace(",3,2,1,", ",3,null,1,"),
    "throw Error()",
  ]) {
    assert.equal(await read(), null);
  }
  rows = game.replace(",3,2,1,", ",-1,2,1,");
  assert.equal((await read())?.phase, "finished");
});

test("Thscore inspection reports a verified pre-kickoff match and anchors name candidates", async (t) => {
  const scheduled = game.replace(",3,2,1,", ",0,0,0,");
  let rows = scheduled;
  t.mock.method(globalThis, "fetch", () => snapshot(rows));
  const evidence: Parameters<InspectProviderMatch>[0][] = [];
  const inspect = () =>
    readThscore(thaiFixture, new AbortController().signal, undefined, (match) =>
      evidence.push(match),
    );
  const expected = {
    home: thaiFixture.homeThai,
    away: thaiFixture.awayThai,
    homeId: "12",
    awayId: "34",
    kickoffAt: Date.parse(thaiFixture.kickoffAt!),
    observedAt: Date.parse("2020-12-05T12:35:00Z"),
    status: "scheduled",
  };
  assert.equal(await inspect(), null);
  assert.deepEqual(evidence.splice(0), [expected]);

  const candidate = scheduled.replace(thaiFixture.awayThai, "ขอนแก่น เอฟซี");
  rows = [
    candidate,
    candidate.replace("11:30", "11:31"),
    candidate.replace(thaiFixture.homeThai, "เชียงใหม่ เอฟซี"),
  ].join("\n");
  assert.equal(await inspect(), null);
  assert.deepEqual(evidence, [
    { ...expected, away: "ขอนแก่น เอฟซี", teamMismatch: true },
  ]);
});

test("Thscore searches an unsupported cup before distinguishing found, alias and missing results", async (t) => {
  const cup = {
    ...thaiFixture,
    competition: "Chang FA Cup",
    organizerTournamentId: null,
  };
  let rows = game;
  let calls = 0;
  t.mock.method(globalThis, "fetch", () => {
    calls++;
    return snapshot(rows, "B[7]=[882,'THA FA','Thai Chang Fa Cup'];");
  });

  assert.equal(await readThscore(cup, new AbortController().signal), null);
  assert.equal(calls, 0);

  const diagnostics: ProviderDiagnostic[] = [];
  const evidence: Parameters<InspectProviderMatch>[0][] = [];
  const inspect = () =>
    readThscore(cup, new AbortController().signal, diagnostics, (match) =>
      evidence.push(match),
    );
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.pop()?.reason, "unsupported-competition");
  assert.equal(evidence.pop()?.away, cup.awayThai);

  rows = game.replace(",3,2,1,", ",0,,null,");
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.pop()?.reason, "unsupported-competition");
  assert.equal(evidence.pop()?.status, "scheduled");

  rows = game.replace(cup.awayThai, "ขอนแก่น เอฟซี");
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.pop()?.reason, "match-not-found");
  assert.equal(evidence.pop()?.teamMismatch, true);

  rows = rows.replace("11:30", "11:31");
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.pop()?.reason, "match-not-found");
  assert.deepEqual(evidence, []);
  assert.equal(calls, 4);
});

test("Thscore matches the former DP Kanchanaburi name in Thai League 2", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    snapshot(game.replace("ขอนแก่น ยูไนเต็ด", "ดีพี กาญจนบุรี")),
  );
  const fixture = {
    ...thaiFixture,
    awayThai: "พลังกาญจน์ เอฟซี",
    teamAliases: aliasesFor("thscore", "เมืองทอง ยูไนเต็ด", "ดีพี กาญจนบุรี"),
  };
  const signal = new AbortController().signal;
  assert.equal((await readThscore(fixture, signal))?.phase, "second-half");
  assert.equal(
    await readThscore(
      {
        ...fixture,
        awayThai: "กาญจนบุรี",
        teamAliases: { ...fixture.teamAliases, away: [] },
      },
      signal,
    ),
    null,
  );
});

test("reads League Cup live scores with matching club aliases", async (t) => {
  const cupFixture = {
    ...fixture,
    kickoffAt: "2020-12-05T12:30:00Z",
    competition: "League Cup",
    organizerTournamentId: "231",
    homeThai: "ทัพหลวง ยูไนเต็ด",
    awayThai: "ทรู แบงค็อก ยูไนเต็ด",
    teamAliases: aliasesFor(
      "thscore",
      "ทับหลวง ยูไนเต็ด",
      "ทรู แบงค็อก ยูไนเต็ด",
    ),
  };
  const cupLeague = "B[50]=[1119,'THA LC','Thailand League Cup'];";
  const cupGame =
    "A[1]=[123,50,12,34,'ทับหลวง ยูไนเต็ด','ทรู แบงค็อก ยูไนเต็ด','2020-12-05 12:30:00','2020-12-05 12:34:00',1,0,0,,,0,0];";
  let rows = cupGame;
  t.mock.method(globalThis, "fetch", () => snapshot(rows, cupLeague));
  const read = (match = cupFixture) =>
    readThscore(match, new AbortController().signal);
  assert.deepEqual(await read(), {
    source: "thscore",
    phase: "live",
    home: 0,
    away: 0,
    minute: 2,
    observedAt: Date.parse("2020-12-05T12:35:00Z"),
  });
  assert.equal(
    await read({ ...cupFixture, organizerTournamentId: "226" }),
    null,
  );
  assert.equal(
    await read({ ...cupFixture, kickoffAt: "2020-12-05T12:31:00Z" }),
    null,
  );
  rows = cupGame.replace("ทับหลวง ยูไนเต็ด", "บ้านบึง ซิตี้");
  assert.equal(
    (
      await read({
        ...cupFixture,
        homeThai: "บูรพา ยูไนเต็ด",
        teamAliases: aliasesFor(
          "thscore",
          "บ้านบึง ซิตี้",
          "ทรู แบงค็อก ยูไนเต็ด",
        ),
      })
    )?.phase,
    "live",
  );
  for (const [providerName, scheduledName] of [
    ["มหาสารคาม ยูไนเต็ด เอฟซี", "มหาสารคาม ซีซี เอฟซี"],
    ["นครปฐม เอฟซี", "นครปฐม ยูไนเต็ด"],
    ["ลำพูน วอร์ริเออร์", "ลำพูน วอริเออร์"],
  ]) {
    rows = cupGame.replace("ทับหลวง ยูไนเต็ด", providerName);
    assert.equal(
      (
        await read({
          ...cupFixture,
          homeThai: scheduledName,
          teamAliases: aliasesFor(
            "thscore",
            providerName,
            "ทรู แบงค็อก ยูไนเต็ด",
          ),
        })
      )?.phase,
      "live",
    );
  }
  rows = cupGame.replace(",1,0,0,", ",0,0,0,");
  assert.equal(await read(), null);
  rows = cupGame.replace(",1,0,0,", ",-1,4,3,");
  assert.equal(await read(), null);
});

test("reads a live League Cup shootout without adding kicks to match goals", async (t) => {
  const cupFixture = {
    ...fixture,
    organizerTournamentId: "231",
    homeThai: "ขอนแก่น เอฟซี",
    awayThai: "สุโขทัย เอฟซี",
  };
  let explanation = ";|;|;|90,2-2;;2,2-2;0-0;";
  t.mock.method(globalThis, "fetch", () =>
    snapshot(
      `A[1]=[123,50,12,34,'ขอนแก่น เอฟซี','สุโขทัย เอฟซี','2020-12-05 11:30:00','',5,2,2,0,2,0,0,3,3,'THA L3NE-3','THA PR-11',,'',,'',100,'${explanation}',0];`,
      "B[50]=[1119,'THA LC','Thailand League Cup'];",
    ),
  );
  const read = () => readThscore(cupFixture, new AbortController().signal);
  assert.deepEqual(await read(), {
    source: "thscore",
    phase: "penalties",
    home: 2,
    away: 2,
    homePens: 0,
    awayPens: 0,
    observedAt: Date.parse("2020-12-05T12:35:00Z"),
    minute: undefined,
  });
  explanation = "90,2-2;;2,3-3;1-2;";
  const ongoing = await read();
  assert.deepEqual(
    [ongoing?.home, ongoing?.away, ongoing?.homePens, ongoing?.awayPens],
    [3, 3, 1, 2],
  );
  for (explanation of [
    "90,1-1;;2,2-2;0-0;",
    "90,2-2;4-4;2,2-2;0-0;",
    "90,2-2;;2,1-1;0-0;",
    "90,2-2;;2,3-2;0-0;",
    "90,2-2;;2,2-2;;",
    "90,2-2;;2,2-2;3-2;1",
    "90,2-2;;3,2-2;0-0;",
  ]) {
    assert.equal(await read(), null);
  }
});

test("verifies League Cup finals and keeps shootout kicks separate from match goals", async (t) => {
  const cupFixture = {
    ...fixture,
    organizerTournamentId: "231",
    homeThai: "ขอนแก่น เอฟซี",
    awayThai: "สุโขทัย เอฟซี",
  };
  let goals = "1,1";
  let explanation = "";
  t.mock.method(globalThis, "fetch", () =>
    snapshot(
      `A[1]=[123,50,12,34,'ขอนแก่น เอฟซี','สุโขทัย เอฟซี','2020-12-05 11:30:00','',-1,${goals},,,0,0,0,0,'THA L3NE-3','THA PR-11',,'',,'',100,'${explanation}',0];`,
      "B[50]=[1119,'THA LC','Thailand League Cup'];",
    ),
  );
  const read = () => readThscore(cupFixture, new AbortController().signal);
  assert.equal(await read(), null);

  goals = "2,0";
  explanation = ";|1;|;|;;;;";
  const regular = await read();
  assert.deepEqual(
    [regular?.phase, regular?.home, regular?.away],
    ["finished", 2, 0],
  );

  goals = "1,1";
  explanation = ";|;|;|90,1-1;;1,3-2;;1";
  const extraTime = await read();
  assert.deepEqual(
    [extraTime?.phase, extraTime?.home, extraTime?.away],
    ["finished", 3, 2],
  );

  explanation = "90,1-1;;1,1-1;5-4;1";
  const shootout = await read();
  assert.deepEqual(shootout, {
    source: "thscore",
    phase: "finished",
    home: 1,
    away: 1,
    homePens: 5,
    awayPens: 4,
    minute: undefined,
    observedAt: Date.parse("2020-12-05T12:35:00Z"),
  });

  goals = "0,0";
  explanation = ";|;|;|90,0-0;;2,0-0;0-0;";
  const pending = await read();
  assert.deepEqual(
    [
      pending?.phase,
      pending?.home,
      pending?.away,
      pending?.homePens,
      pending?.awayPens,
    ],
    ["penalties", 0, 0, 0, 0],
  );
  goals = "1,1";

  for (explanation of [
    "90,1-1;4-4;1,2-1;;1",
    "90,2-2;;1,4-3;;1",
    "90,1-1;;1,0-0;4-5;2",
    "90,1-1;;1,1-1;4-4;1",
    "90,1-1;;1,1-1;4-5;1",
    "90,1-1;;1,3-2;4-5;2",
  ]) {
    assert.equal(await read(), null);
  }
});

test("reports safe request failures to every reader of a shared request", async (t) => {
  let issue = "network";
  let calls = 0;
  t.mock.method(globalThis, "fetch", (_url: URL, init: RequestInit) => {
    calls++;
    if (issue === "json") return new Response("Private upstream error details");
    if (issue === "timeout") {
      return new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      });
    }
    throw new TypeError("Private upstream error details");
  });
  const a: ProviderDiagnostic[] = [];
  const b: ProviderDiagnostic[] = [];
  const signal = new AbortController().signal;
  assert.deepEqual(
    await Promise.all([
      readThscore(thaiFixture, signal, a),
      readThscore(thaiFixture, signal, b),
    ]),
    [null, null],
  );
  assert.equal(calls, 1);
  assert.deepEqual(a, [{ stage: "match", reason: "network-error" }]);
  assert.deepEqual(b, a);

  issue = "json";
  const invalid: ProviderDiagnostic[] = [];
  assert.equal(
    await readThscore(thaiFixture, new AbortController().signal, invalid),
    null,
  );
  assert.deepEqual(invalid, [{ stage: "match", reason: "invalid-payload" }]);

  issue = "timeout";
  const timedOut: ProviderDiagnostic[] = [];
  const controller = new AbortController();
  const pending = readThscore(thaiFixture, controller.signal, timedOut);
  controller.abort(new DOMException("Private abort details", "TimeoutError"));
  assert.equal(await pending, null);
  assert.deepEqual(timedOut, [{ stage: "match", reason: "timeout" }]);
});

test("respects Retry-After across matches from the same provider", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", () => {
    calls++;
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "300" },
    });
  });
  const first: ProviderDiagnostic[] = [];
  const second: ProviderDiagnostic[] = [];
  await readSportScore({ ...fixture }, new AbortController().signal, first);
  await readSportScore({ ...fixture }, new AbortController().signal, second);
  assert.equal(calls, 1);
  assert.deepEqual(first[0], {
    stage: "team-lookup",
    reason: "http-error",
    httpStatus: 429,
  });
  assert.deepEqual(second[0], {
    stage: "team-lookup",
    reason: "rate-limit-backoff",
    httpStatus: 429,
  });
});
