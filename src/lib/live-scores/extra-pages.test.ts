import assert from "node:assert/strict";
import test from "node:test";
import type { ProviderMatchEvidence } from "./inspection-evidence.ts";
import {
  readFotMob,
  readFotMobCupClock,
  readFotMobEvents,
  readSoccerVista,
} from "./extra-pages.ts";
import type { ProviderDiagnostic, ProviderFixture } from "./providers.ts";
import { aliasesFor, teamAlias } from "./team-identity.test-support.ts";

const fixture: ProviderFixture = {
  id: "match-1",
  competition: "Thai League 1",
  homeName: "Singha Chiangrai United",
  awayName: "Ayutthaya United",
  kickoffAt: "2025-02-02T18:00:00+07:00",
  status: "scheduled",
  teamAliases: {
    home: [
      teamAlias("fotmob", "Chiangrai United"),
      teamAlias("soccervista", "Chiangrai Utd"),
    ],
    away: [teamAlias("fotmob", "Ayutthaya United FC")],
  },
};
const utcTime = "2025-02-02T11:00:00.000Z";
const game = {
  home: { name: "Chiangrai United", score: 2 },
  away: { name: "Ayutthaya United FC", score: 1 },
  status: {
    utcTime,
    started: true,
    cancelled: false,
    ongoing: true,
    finished: false,
    liveTime: { short: "81\u200e’\u200e" },
  },
};
const signal = () => new AbortController().signal;

function fotMobDocument(pageProps: unknown) {
  const data = { props: { pageProps } };
  return new Response(
    `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`,
  );
}

function fotMobPage(allMatches: unknown[]) {
  return fotMobDocument({ fixtures: { allMatches } });
}

test("FotMob inspection reports the exact scheduled fixture and rejects evidence from a different kickoff", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    fotMobPage([
      { ...game, status: { ...game.status, started: false, ongoing: false } },
    ]),
  );
  const matches: ProviderMatchEvidence[] = [];
  const inspect = (match: ProviderMatchEvidence) => matches.push(match);
  assert.equal(await readFotMob(fixture, signal(), [], inspect), null);
  assert.equal(
    await readFotMob(
      { ...fixture, kickoffAt: "2025-02-02T11:30:00Z" },
      signal(),
      [],
      inspect,
    ),
    null,
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].status, "scheduled");
  assert.equal(matches[0].home, "Chiangrai United");
});

test("FotMob distinguishes a verified unsupported fixture from a candidate and an absent fixture", async (t) => {
  const cup = { ...fixture, competition: "Thai FA Cup" };
  const evidence: ProviderMatchEvidence[] = [];
  const diagnostics: ProviderDiagnostic[] = [];
  let games: unknown[] = [game];
  let selectedSeason = "2024/2025";
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.pathname, "/leagues/11023/matches/fa-cup");
    assert.equal(url.searchParams.get("season"), "2024-2025");
    return fotMobDocument({
      details: { selectedSeason },
      fixtures: { allMatches: games },
    });
  });
  const read = () =>
    readFotMob(cup, signal(), diagnostics, (match) => evidence.push(match));

  assert.equal(await read(), null);
  assert.equal(evidence[0]?.away, "Ayutthaya United FC");
  assert.equal(evidence[0]?.teamMismatch, undefined);
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");

  evidence.length = 0;
  games = [{ ...game, away: { name: "Ayutthaya" } }];
  assert.equal(await read(), null);
  assert.equal(evidence[0]?.teamMismatch, true);
  assert.equal(diagnostics.at(-1)?.reason, "match-not-found");

  evidence.length = 0;
  games = [
    { ...game, status: { ...game.status, utcTime: "2025-02-02T11:30:00Z" } },
  ];
  assert.equal(await read(), null);
  assert.equal(evidence.length, 0);
  assert.equal(diagnostics.at(-1)?.reason, "match-not-found");

  selectedSeason = "2025/2026";
  assert.equal(await read(), null);
  assert.equal(diagnostics.at(-1)?.reason, "search-unavailable");
});

test("FotMob can verify a fixture in an unmapped competition from a saved team's fixture page", async (t) => {
  const evidence: ProviderMatchEvidence[] = [];
  const diagnostics: ProviderDiagnostic[] = [];
  const unknown = {
    ...fixture,
    competition: "Other Cup",
    teamAliases: {
      home: [
        { ...teamAlias("fotmob", "Chiangrai United"), providerTeamId: "123" },
      ],
      away: fixture.teamAliases!.away,
    },
  };
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.pathname, "/teams/123/fixtures/chiangrai-united");
    return fotMobDocument({
      fallback: {
        "team-123": {
          fixtures: {
            allFixtures: {
              fixtures: [{ ...game, home: { ...game.home, id: 123 } }],
            },
          },
        },
      },
    });
  });
  assert.equal(
    await readFotMob(unknown, signal(), diagnostics, (match) =>
      evidence.push(match),
    ),
    null,
  );
  assert.equal(evidence[0]?.homeId, "123");
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");
});

test("FotMob reads running and stoppage clocks from the league fixture list", async (t) => {
  let status = game.status;
  t.mock.method(globalThis, "fetch", () => fotMobPage([{ ...game, status }]));
  const result = await readFotMob(fixture, signal());
  assert.equal(result?.source, "fotmob");
  assert.equal(result?.phase, "second-half");
  assert.equal(result?.minute, 81);
  assert.equal(result?.home, 2);
  assert.equal(result?.away, 1);
  status = { ...status, liveTime: { short: "45+3′" } };
  assert.equal((await readFotMob(fixture, signal()))?.stoppageMinute, "45+3");
  status = { ...status, finished: true, ongoing: false };
  assert.equal((await readFotMob(fixture, signal()))?.phase, "finished");
});

test("FotMob accepts a combined T1 tally with fresh half clocks and rejects conflicts", async (t) => {
  const halfs = { firstHalfStarted: "02.02.2025 12:00:00" };
  const status = {
    ...game.status,
    halfs,
    scoreStr: "2 - 1",
    liveTime: { short: "47′", long: "46:30", basePeriod: 45 },
  };
  const listing = {
    home: { name: game.home.name },
    away: { name: game.away.name },
    status,
  };
  let row: unknown = listing;
  t.mock.method(globalThis, "fetch", () => fotMobPage([row]));
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2025-02-02T11:46:31Z"),
  });
  const read = () => readFotMob(fixture, signal());
  const first = await read();
  assert.deepEqual(
    [first?.home, first?.away, first?.phase, first?.stoppageMinute],
    [2, 1, "live", "45+2"],
  );
  t.mock.timers.setTime(Date.parse("2025-02-02T12:51:05Z"));
  assert.equal(await read(), null);
  row = {
    ...listing,
    status: {
      ...status,
      liveTime: { short: "HT", long: "Half-Time", basePeriod: 45 },
    },
  };
  assert.equal(await read(), null);
  row = {
    ...listing,
    status: {
      ...status,
      halfs: { ...halfs, secondHalfStarted: "02.02.2025 13:00:00" },
      liveTime: { short: "97′", long: "96:00", basePeriod: 90 },
    },
  };
  assert.equal((await read())?.stoppageMinute, "90+7");
  const final = { ...status, finished: true, ongoing: false };
  row = { ...listing, status: final };
  assert.equal((await read())?.phase, "finished");
  row = { ...listing, status: { ...final, scoreStr: "2 - 1 (5 - 4)" } };
  assert.equal(await read(), null);
  row = { ...game, status: { ...final, scoreStr: "1 - 2" } };
  assert.equal(await read(), null);
});

test("FotMob rejects ambiguous, mismatched, invalid and inactive rows", async (t) => {
  let rows: unknown[];
  t.mock.method(globalThis, "fetch", () => fotMobPage(rows));
  for (rows of [
    [game, game],
    [{ ...game, home: game.away, away: game.home }],
    [{ ...game, away: { ...game.away, score: null } }],
    ...[
      { utcTime: "2025-02-02T10:00:00Z" },
      { cancelled: true },
      { started: false },
      { ongoing: false },
      { liveTime: { short: "FT" } },
      { liveTime: { short: "18:00" } },
    ].map((status) => [{ ...game, status: { ...game.status, ...status } }]),
  ])
    assert.equal(await readFotMob(fixture, signal()), null);
});

test("FotMob Cup events validate listing and detail identity and exclude shootout kicks", async (t) => {
  const cup = {
    ...fixture,
    organizerTournamentId: "231",
    homeName: "Mahasarakham CC FC",
    teamAliases: aliasesFor(
      "fotmob",
      "Mahasarakham Sam Bai Tao",
      "Ayutthaya United FC",
    ),
  };
  const home = { name: "Mahasarakham Sam Bai Tao" };
  const match = {
    ...game,
    id: "1000023094",
    home,
    pageUrl: "/matches/mahasarakham-vs-ayutthaya/abc123#1000023094",
  };
  const general = {
    matchId: match.id,
    leagueId: 11024,
    started: true,
    homeTeam: home,
    awayTeam: match.away,
    matchTimeUTCDate: utcTime,
  };
  const penalty = {
    type: "Goal",
    time: 18,
    isHome: true,
    goalDescriptionKey: "penalty",
    player: { name: "Named Player" },
  };
  const foul = {
    type: "Card",
    card: "YellowRed",
    time: 90,
    overloadTime: 4,
    isHome: false,
    player: { name: "Dismissed Player" },
  };
  let listing = [match];
  let matchGeneral = general;
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.origin, "https://www.fotmob.com");
    if (url.pathname === "/leagues/11024/overview/league-cup")
      return fotMobPage(listing);
    assert.equal(url.pathname, "/matches/mahasarakham-vs-ayutthaya/abc123");
    return fotMobDocument({
      general: matchGeneral,
      content: {
        matchFacts: {
          events: {
            events: [
              penalty,
              penalty,
              foul,
              {
                ...penalty,
                time: 55,
                isHome: false,
                goalDescriptionKey: "owngoal",
                ownGoal: true,
              },
              { ...penalty, time: 3, isPenaltyShootoutEvent: true },
              { ...foul, time: 35, overloadTime: null, card: "Yellow" },
            ],
          },
        },
      },
    });
  });

  const events = await readFotMobEvents(cup, signal());
  assert.deepEqual(
    events?.map(({ kind, team, minute, detail, player }) => [
      kind,
      team,
      minute,
      detail,
      player,
    ]),
    [
      ["goal", "home", "18", "penalty", "Named Player"],
      ["red-card", "away", "90+4", "second-yellow", "Dismissed Player"],
      ["goal", "away", "55", "own-goal", "Named Player"],
      ["yellow-card", "away", "35", undefined, "Dismissed Player"],
    ],
  );
  matchGeneral = { ...general, matchTimeUTCDate: "2025-02-02T12:00:00Z" };
  assert.equal(await readFotMobEvents(cup, signal()), null);
  matchGeneral = general;
  listing = [match, match];
  assert.equal(await readFotMobEvents(cup, signal()), null);
  listing = [{ ...match, pageUrl: `//example.test${match.pageUrl}` }];
  assert.equal(await readFotMobEvents(cup, signal()), null);
});

test("FotMob's Cup clock requires the same verified fixture, score and extra-time half", async (t) => {
  const cup = {
    ...fixture,
    organizerTournamentId: "231",
    competition: "League Cup",
    homeName: "Khon Kaen FC",
    awayName: "Sukhothai FC",
    teamAliases: aliasesFor("fotmob", "Khonkaen FC", "Sukhothai FC"),
    kickoffAt: "2026-12-08T11:00:00Z",
  };
  const score = { home: 2, away: 2 };
  const firstHalfStarted = "08.12.2026 12:00:16";
  const firstExtraHalfStarted = "08.12.2026 13:56:22";
  const ongoing = {
    ...game,
    home: { name: "Khonkaen FC" },
    away: { name: "Sukhothai FC" },
    status: {
      ...game.status,
      utcTime: cup.kickoffAt,
      scoreStr: "2 - 2",
      halfs: {
        firstHalfStarted,
        firstExtraHalfStarted,
        secondExtraHalfStarted: "08.12.2026 14:15:16",
      },
      liveTime: { short: "116\u200e’\u200e", long: "115:01", basePeriod: 120 },
    },
  };
  let rows: unknown[] = [ongoing];
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2026-12-08T13:25:25Z"),
  });
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.pathname, "/leagues/11024/overview/league-cup");
    return fotMobPage(rows);
  });
  const read = (expected = score) =>
    readFotMobCupClock(cup, expected, signal());
  assert.deepEqual(await read(), { minute: 116 });
  assert.equal(await read({ home: 4, away: 4 }), null);
  t.mock.timers.setTime(Date.parse("2026-12-08T13:27:18Z"));
  assert.equal(await read(), null);
  t.mock.timers.setTime(Date.parse("2026-12-08T13:25:11Z"));
  assert.equal(await read(), null);
  t.mock.timers.setTime(Date.parse("2026-12-08T13:12:45Z"));
  rows = [
    {
      ...ongoing,
      status: {
        ...ongoing.status,
        halfs: { firstHalfStarted, firstExtraHalfStarted },
        liveTime: { short: "105+2′", long: "106:15", basePeriod: 105 },
      },
    },
  ];
  assert.deepEqual(await read(), { stoppageMinute: "105+2" });
  t.mock.timers.setTime(Date.parse("2026-12-08T13:25:25Z"));
  for (rows of [
    [ongoing, ongoing],
    [{ ...ongoing, away: { name: "Khonkaen FC" } }],
    ...[
      { utcTime: "2026-12-08T11:30:00Z" },
      { ongoing: false },
      { finished: true },
      { halfs: { firstExtraHalfStarted } },
      {
        halfs: {
          ...ongoing.status.halfs,
          firstHalfStarted: "08.12.2026 12:20:16",
        },
      },
      {
        halfs: {
          ...ongoing.status.halfs,
          secondExtraHalfStarted: "31.02.2026 14:15:16",
        },
      },
      { liveTime: { short: "118′", basePeriod: 90 } },
      { liveTime: { short: "ET HT", basePeriod: 105 } },
      { liveTime: { short: "120′", basePeriod: 120, penalties: "2 - 3" } },
    ].map((status) => [
      { ...ongoing, status: { ...ongoing.status, ...status } },
    ]),
  ])
    assert.equal(await read(), null);
});

const event = {
  "@type": "SportsEvent",
  name: "Chiangrai Utd vs Ayutthaya United",
  startDate: utcTime,
  url: "https://www.soccervista.com/event/chiangrai-utd-ayutthaya-united/Ab12/",
};

function structured(data: unknown) {
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

test("SoccerVista inspection reports a scheduled fixture only after checking both pages", async (t) => {
  const scheduled = {
    ...event,
    eventStatus: "https://schema.org/EventScheduled",
  };
  let detail = { ...scheduled, startDate: "2025-02-02T11:30:00Z" };
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(structured(url.href === event.url ? detail : scheduled)),
  );
  const matches: ProviderMatchEvidence[] = [];
  const inspect = (match: ProviderMatchEvidence) => matches.push(match);
  assert.equal(await readSoccerVista(fixture, signal(), [], inspect), null);
  assert.equal(matches.length, 0);
  detail = scheduled;
  assert.equal(await readSoccerVista(fixture, signal(), [], inspect), null);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].status, "scheduled");
  assert.equal(matches[0].away, "Ayutthaya United");
});

test("SoccerVista verifies a found fixture before declining score coverage and does not infer absence from the front page", async (t) => {
  const cup = { ...fixture, competition: "Thai FA Cup" };
  const diagnostics: ProviderDiagnostic[] = [];
  const evidence: ProviderMatchEvidence[] = [];
  let listing = structured(event);
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    paths.push(url.pathname);
    return new Response(url.pathname === "/" ? listing : structured(event));
  });
  const read = () =>
    readSoccerVista(cup, signal(), diagnostics, (match) =>
      evidence.push(match),
    );
  assert.equal(await read(), null);
  assert.deepEqual(paths, ["/", new URL(event.url).pathname]);
  assert.equal(evidence[0]?.away, "Ayutthaya United");
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");

  evidence.length = 0;
  listing = "<html>Front page without schedule data</html>";
  assert.equal(await read(), null);
  assert.equal(evidence.length, 0);
  assert.equal(diagnostics.at(-1)?.reason, "search-unavailable");
});

test("SoccerVista matches the listing and detail and reads only the live header", async (t) => {
  let detail = event;
  let header =
    "Home Thai League 1 Chiangrai Utd &nbsp;vs&nbsp; Ayutthaya United CHI ,&nbsp; <b>2:1</b> 81&#039;";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(
        url.href === event.url
          ? structured(detail) + header + " H2H 9:0 67&#039;"
          : structured({ itemListElement: [{ item: event }] }),
      ),
  );
  const result = await readSoccerVista(fixture, signal());
  assert.equal(result?.source, "soccervista");
  assert.equal(result?.minute, 81);
  assert.equal(result?.home, 2);
  assert.equal(result?.away, 1);
  detail = { ...event, startDate: "2025-02-02T09:30:00Z" };
  assert.equal(await readSoccerVista(fixture, signal()), null);
  detail = event;
  header = header.replace("81&#039;", "TBD");
  assert.equal(await readSoccerVista(fixture, signal()), null);
  header = "";
  assert.equal(await readSoccerVista(fixture, signal()), null);
});

test("SoccerVista verifies suffixless UTC times on both league and detail pages", async (t) => {
  const listing = {
    ...event,
    "@type": ["Event", "SportsEvent"],
    startDate: "2025-02-02T11:00:00",
  };
  let startDate = "2025-02-02T11:00";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(
        url.href === event.url
          ? structured({ ...event, startDate }) +
              "Home Thai League 1 Chiangrai Utd vs Ayutthaya United CHI , 1:0 HT"
          : structured(listing),
      ),
  );
  const read = () => readSoccerVista(fixture, signal());
  assert.equal((await read())?.phase, "halftime");
  startDate = "2025-02-02T18:00";
  assert.equal(await read(), null);
  startDate = "2025-02-02T11:00";
  listing.startDate = "2025-02-02T11:00:01";
  assert.equal(await read(), null);
  listing.startDate = "2025-02-02T11:00:00";
  listing["@type"] = ["Event"];
  assert.equal(await read(), null);
});

test("SoccerVista ignores external URLs and ambiguous meetings", async (t) => {
  let entries: unknown[];
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    calls.push(url.pathname);
    return new Response(structured(entries));
  });
  for (entries of [
    [
      {
        ...event,
        url: event.url.replace("www.soccervista.com", "example.org"),
      },
    ],
    [event, { ...event, url: event.url.replace("Ab12", "Cd34") }],
    [{ ...event, name: "Ayutthaya United vs Chiangrai Utd" }],
  ])
    assert.equal(await readSoccerVista(fixture, signal()), null);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((path) => path.startsWith("/thailand/thai-league-1/")));
});

test("both page readers skip other competitions without contacting a provider", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", () => new Response(""));
  const cup = { ...fixture, competition: "Thai FA Cup" };
  assert.equal(await readFotMob(cup, signal()), null);
  assert.equal(await readSoccerVista(cup, signal()), null);
  assert.equal(fetchMock.mock.callCount(), 0);
});
