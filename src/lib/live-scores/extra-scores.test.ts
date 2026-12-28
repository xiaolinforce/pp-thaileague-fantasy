import assert from "node:assert/strict";
import test from "node:test";
import type { ProviderMatchEvidence } from "./inspection-evidence.ts";
import {
  read365Scores,
  readFlashscore,
  readFlashscoreCupShootout,
  readFlashscoreEvents,
} from "./extra-scores.ts";
import type { ProviderDiagnostic, ProviderFixture } from "./providers.ts";
import { aliasesFor, teamAlias } from "./team-identity.test-support.ts";

const fixture: ProviderFixture = {
  id: "sample",
  homeName: "Singha Chiangrai United",
  awayName: "Ayutthaya United",
  kickoffAt: "2020-12-05T11:00:00Z",
  competition: "Thai League 1",
  status: "scheduled",
  teamAliases: {
    home: [
      teamAlias("365scores", "Chiangrai United"),
      teamAlias("flashscore", "Chiangrai Utd"),
    ],
    away: [teamAlias("365scores", "Ayutthaya FC")],
  },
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
      {
        ...fixture,
        homeName: fixture.awayName,
        awayName: fixture.homeName,
        teamAliases: {
          home: fixture.teamAliases!.away,
          away: fixture.teamAliases!.home,
        },
      },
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

test("365Scores accepts the Just Ended status for a verified match", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      games: [{ ...game, statusText: "Just Ended", gameTime: 90 }],
    }),
  );
  assert.equal((await read365Scores(fixture, signal()))?.phase, "finished");
});

test("365Scores reports an identified scheduled fixture without a live score", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    Response.json({
      games: [{ ...game, statusText: "Scheduled" }],
    }),
  );
  const matches: ProviderMatchEvidence[] = [];
  assert.equal(
    await read365Scores(fixture, signal(), [], (match) => matches.push(match)),
    null,
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].status, "scheduled");
  assert.equal(matches[0].home, "Chiangrai United");
  assert.equal(matches[0].kickoffAt, Date.parse(fixture.kickoffAt!));
});

test("365Scores checks the full date before deciding whether it supports the score", async (t) => {
  const cup = { ...fixture, competition: "Shopee Cup 2026/27" };
  const matches: ProviderMatchEvidence[] = [];
  const diagnostics: ProviderDiagnostic[] = [];
  let games = [{ ...game, competitionId: 8490 }];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.pathname, "/web/games/allscores/");
    assert.equal(url.searchParams.get("startDate"), "05/12/2020");
    assert.equal(url.searchParams.get("endDate"), "05/12/2020");
    assert.equal(url.searchParams.has("competitions"), false);
    return Response.json({ games });
  });
  const read = () =>
    read365Scores(cup, signal(), diagnostics, (item) => matches.push(item));
  assert.equal(await read(), null);
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");
  assert.equal(matches.at(-1)?.away, "Ayutthaya FC");
  assert.equal(matches.at(-1)?.teamMismatch, undefined);

  games = [
    { ...games[0], awayCompetitor: { name: "Ayutthaya City", score: 0 } },
  ];
  assert.equal(await read(), null);
  assert.equal(matches.at(-1)?.teamMismatch, true);
  assert.equal(diagnostics.at(-1)?.reason, "match-not-found");

  games = [{ ...games[0], competitionId: 999 }];
  matches.length = 0;
  assert.equal(await read(), null);
  assert.deepEqual(matches, []);
  assert.equal(diagnostics.at(-1)?.reason, "match-not-found");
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

test("Flashscore checks the detail kickoff before reporting a one-sided identity candidate", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2020-12-05T12:00:00Z"));
  const match = { ...fixture, awayName: "Ayutthaya City" };
  let kickoff = "05.12.2020 13:00";
  let detailAway = "Ayutthaya Utd";
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    calls.push(url.pathname);
    return new Response(
      url.pathname === "/"
        ? `<div id="score-data">${heading}${row}</div>`
        : detail("2nd Half - 72'")
            .replace("05.12.2020 12:00", kickoff)
            .replaceAll("Ayutthaya Utd", detailAway),
    );
  });
  const matches: ProviderMatchEvidence[] = [];
  assert.equal(await readFlashscore(match, signal()), null);
  assert.deepEqual(calls, ["/"]);
  const inspect = (evidence: ProviderMatchEvidence) => matches.push(evidence);
  assert.equal(await readFlashscore(match, signal(), [], inspect), null);
  assert.deepEqual(matches, []);
  kickoff = "05.12.2020 12:00";
  detailAway = "Unrelated FC";
  assert.equal(await readFlashscore(match, signal(), [], inspect), null);
  assert.deepEqual(matches, []);
  detailAway = "Ayutthaya City";
  assert.equal(await readFlashscore(match, signal(), [], inspect), null);
  assert.deepEqual(matches, [
    {
      home: "Chiangrai Utd",
      away: "Ayutthaya Utd",
      kickoffAt: Date.parse(fixture.kickoffAt!),
      teamMismatch: true,
    },
  ]);
});

test("Flashscore admin inspection can find an unsupported cup match on a dated board", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2020-12-06T12:00:00Z"));
  const cup = { ...fixture, competition: "Thai League Cup" };
  const matches: ProviderMatchEvidence[] = [];
  const diagnostics: ProviderDiagnostic[] = [];
  let seenDate = "05.12.2020 12:00";
  let calls = 0;
  t.mock.method(globalThis, "fetch", (url: URL) => {
    calls++;
    if (url.pathname === "/") {
      assert.equal(url.searchParams.get("d"), "-1");
      return new Response(
        `<div id="score-data"><h4>THAILAND: League Cup</h4>${row}</div>`,
      );
    }
    return new Response(
      detail("2nd Half - 72'").replace("05.12.2020 12:00", seenDate),
    );
  });
  assert.equal(await readFlashscore(cup, signal()), null);
  assert.equal(calls, 0);
  const read = () =>
    readFlashscore(cup, signal(), diagnostics, (item) => matches.push(item));
  assert.equal(await read(), null);
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");
  assert.deepEqual(
    matches.map((match) => match.away),
    ["Ayutthaya Utd"],
  );
  seenDate = "05.12.2020 12:05";
  matches.length = 0;
  assert.equal(await read(), null);
  assert.equal(diagnostics.at(-1)?.reason, "match-not-found");
  assert.deepEqual(matches, []);
});

test("Flashscore verifies Thai FA Cup regulation scores and skips unconfirmed finals", async (t) => {
  const cup = { ...fixture, competition: "Chang FA Cup" };
  let league = "THAILAND: Thai FA Cup";
  let kickoff = "05.12.2020 12:00";
  let status = "2nd Half - 52'";
  let goals = "0-0";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(
        url.pathname === "/"
          ? `<h4>${league}</h4>${row}`
          : detail(status)
              .replaceAll("2-1", goals)
              .replace("05.12.2020 12:00", kickoff),
      ),
  );
  const read = () => readFlashscore({ ...cup }, signal());
  const score = await read();
  assert.deepEqual(
    [score?.phase, score?.minute, score?.home, score?.away],
    ["second-half", 52, 0, 0],
  );
  status = "Finished";
  assert.equal(await read(), null);
  status = "After Penalties";
  assert.equal(await read(), null);
  status = "Finished";
  goals = "1-0";
  assert.equal((await read())?.phase, "finished");
  kickoff = "05.12.2020 12:05";
  assert.equal(await read(), null);
  kickoff = "05.12.2020 12:00";
  league = "THAILAND: League Cup";
  assert.equal(await read(), null);
});

test("Flashscore reads Shopee Cup regulation only for the exact fixture", async (t) => {
  const match = {
    ...fixture,
    competition: "Shopee Cup 2026/27",
    homeName: "Borneo FC Samarinda",
    awayName: "Ratchaburi FC",
    teamAliases: aliasesFor("flashscore", "Borneo", "Ratchaburi"),
  };
  const listing =
    "<h4>ASIA: ASEAN Club Championship</h4>" +
    '<span>73</span>Borneo - Ratchaburi <a href="/match/sample01/">1-2</a><br />';
  let status = "2nd Half - 73'";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(
        url.pathname === "/"
          ? listing
          : detail(status)
              .replaceAll("Chiangrai Utd", "Borneo")
              .replaceAll("Ayutthaya Utd", "Ratchaburi")
              .replaceAll("2-1", "1-2"),
      ),
  );
  const score = await readFlashscore(match, signal());
  assert.deepEqual(
    [score?.phase, score?.home, score?.away, score?.minute],
    ["second-half", 1, 2, 73],
  );
  assert.equal(
    await readFlashscore(
      { ...match, kickoffAt: "2020-12-05T12:00:00Z" },
      signal(),
    ),
    null,
  );
  status = "After Penalties";
  assert.equal(await readFlashscore(match, signal()), null);
});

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

test("Flashscore keeps bare stoppage clocks only for the corresponding half", async (t) => {
  let status = "1st Half - 45+'";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(url.pathname === "/" ? heading + row : detail(status)),
  );
  const read = () => readFlashscore({ ...fixture }, signal());
  assert.equal((await read())?.stoppageMinute, "45+");
  status = "2nd Half - 90+'";
  assert.equal((await read())?.stoppageMinute, "90+");
  status = "1st Half - 48'";
  assert.equal((await read())?.stoppageMinute, "45+3");
  status = "2nd Half - 48'";
  assert.equal((await read())?.stoppageMinute, undefined);
  for (status of ["2nd Half - 45+'", "1st Half - 90+'", "1st Half - 43+'"]) {
    assert.equal(await read(), null);
  }
});

test("Flashscore matches league club aliases with red-card icons on either side", async (t) => {
  const icon = '<img src="blank.gif" alt="" class="rcard-1">';
  let list = "";
  let page = "";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) => new Response(url.pathname === "/" ? list : page),
  );
  for (const [league, homeName, awayName, home, away] of [
    [
      "1",
      "Sukhothai FC",
      "Singha Chiangrai United",
      "Sukhothai",
      "Chiangrai Utd",
    ],
    ["1", "Lamphun Warriors", "PT Prachuap FC", "Lamphun Warrior", "Prachuap"],
    ["2", "Phrae United", "PT Satun FC", "Phrae", "Satun FC"],
    ["2", "Songkhla FC", "Chanthaburi FC", "Songkhla", "Chanthaburi"],
    ["1", "True Bangkok United", "Chonburi FC", "Bangkok Utd", "Chonburi"],
    ["1", "Uthai Thani FC", "BG Pathum United", "Uthai Thani", "Pathum United"],
    ["2", "Chainat Hornbill", "Mahasarakham CC FC", "Chainat", "Mahasarakham"],
    [
      "2",
      "Muang Loei United",
      "Nakhonpathom United",
      "Muang Loei",
      "Nakhon Pathom",
    ],
    ["2", "Pattaya United", "Uttaradit FC", "Pattaya United", "Uttaradit"],
    [
      "2",
      "Kanchanaburi Power FC",
      "Muangthong United",
      "Kanchanaburi",
      "Muang Thong Utd",
    ],
    [
      "2",
      "Nakhonratchasima Mazda FC",
      "Kasetsart FC",
      "Nakhon Ratchasima FC",
      "Kasetsart",
    ],
  ]) {
    const match = {
      ...fixture,
      competition: "Thai League " + league,
      homeName,
      awayName,
      teamAliases: aliasesFor("flashscore", home, away),
    };
    page = detail("2nd Half - 72'")
      .replaceAll("Chiangrai Utd", home)
      .replaceAll("Ayutthaya Utd", away);
    for (const clubs of [
      home + " - " + away + icon,
      home + icon + " - " + away,
    ]) {
      list =
        heading.replace("League 1", "League " + league) +
        row.replace("Chiangrai Utd - Ayutthaya Utd", clubs);
      assert.equal(
        (await readFlashscore({ ...match }, signal()))?.minute,
        72,
        clubs,
      );
    }
    list = list.replace("rcard-1", "other");
    assert.equal(await readFlashscore({ ...match }, signal()), null);
  }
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
    teamAliases: aliasesFor("flashscore", "Muang Thong Utd", "Khonkaen Utd."),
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

test("Flashscore events match the League Cup kickoff and parse only reported goal and card incidents", async (t) => {
  const cup = {
    ...fixture,
    homeName: "Phichit United 2025",
    awayName: "Chonburi FC",
    teamAliases: aliasesFor("flashscore", "Phichit United", "Chonburi"),
    competition: "League Cup",
    organizerTournamentId: "231",
    kickoffAt: "2026-12-08T11:30:00Z",
  };
  const today =
    '<h4>THAILAND: League Cup</h4><span class="live">52\'</span>Phichit United - Chonburi <a href="/match/8lmivVNH/" class="live">0-3</a><br />';
  const incident = (minute: string, icon: string, name: string, team: string) =>
    '<div class="incident soccer">' +
    '<p class="i-field time-wide">' +
    minute +
    "'</p>" +
    '<p class="i-field icon ' +
    icon +
    '">&nbsp;</p>' +
    name +
    " [" +
    team +
    "]</div>";
  const goal = incident("15", "ball", "Burapha Y. (Helper A.) ()", "CHO");
  let hour = "12:30";
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL) => {
    paths.push(url.pathname);
    const html =
      "<title>PHI 0-3 CHO | Phichit United - Chonburi</title>" +
      '<div class="detail">08.12.2026 ' +
      hour +
      "</div>" +
      '<div id="detail-tab-content"><h4>1st Half: <b>0-3</b></h4><div class="detail">' +
      goal +
      incident("15", "ball", "Burapha Y. (Helper A.)", "CHO") +
      incident("15", "ball", "Burapha Y. ()", "CHO") +
      incident("32", "ball", "Another Scorer (Penalty)", "CHO") +
      incident("36", "ball", "Phadungpattanodom B. (Own goal) ()", "CHO") +
      incident("44", "y-card", "Home Player", "PHI") +
      incident("45+2", "yr-card", "O&#39;Brien", "CHO") +
      incident("45+3", "r-card", "", "PHI") +
      incident("45+4", "r-card", "Other Match", "OUT") +
      incident("45+5", "penalty-missed", "Missed Player", "CHO") +
      '</div><h4>Penalties: <b>0-1</b></h4><div class="detail">' +
      incident("1", "ball", " (Penalty)", "CHO") +
      "</div></div><h5>Odds</h5>" +
      incident("46", "r-card", "Outside Summary", "CHO");
    return new Response(url.pathname === "/" ? today : html);
  });
  assert.equal(await readFlashscore(cup, signal()), null);
  const events = await readFlashscoreEvents(cup, signal());
  assert.deepEqual(
    events?.map(({ minute, kind, team, player, detail }) => [
      minute,
      kind,
      team,
      player,
      detail,
    ]),
    [
      ["15", "goal", "away", "Burapha Y.", undefined],
      ["32", "goal", "away", "Another Scorer", "penalty"],
      ["36", "goal", "away", "Phadungpattanodom B.", "own-goal"],
      ["44", "yellow-card", "home", "Home Player", undefined],
      ["45+2", "red-card", "away", "O'Brien", "second-yellow"],
      ["45+3", "red-card", "home", "", undefined],
    ],
  );
  hour = "12:31";
  assert.equal(await readFlashscoreEvents(cup, signal()), null);
  assert.deepEqual(paths, ["/", "/match/8lmivVNH/", "/match/8lmivVNH/"]);
});

test("Flashscore League Cup incidents match alternate spellings on both the listing and detail page", async (t) => {
  let providerName = "";
  t.mock.method(globalThis, "fetch", (url: URL) => {
    const list = `<h4>THAILAND: League Cup</h4><span>20'</span>${providerName} - Pattani <a href="/match/EoW1onVp/">1-0</a><br />`;
    const match = `<title>HOME 1-0 PAT | ${providerName} - Pattani</title>
      <div class="detail">09.12.2026 12:00</div>
      <div id="detail-tab-content"><h4>1st Half: <b>1-0</b></h4><div class="detail">
      <div class="incident soccer"><p class="i-field time-wide">18'</p><p class="i-field icon ball">&nbsp;</p>Scorer [HOME]</div>
      </div></div><h5>Odds</h5>`;
    return new Response(url.pathname === "/" ? list : match);
  });
  for (const [listedName, scheduledName] of [
    ["Mahasarakham", "Mahasarakham CC FC"],
    ["Songkhla", "Songkhla FC"],
    ["Nakhon Pathom", "Nakhonpathom United"],
  ]) {
    providerName = listedName;
    const events = await readFlashscoreEvents(
      {
        ...fixture,
        competition: "League Cup",
        organizerTournamentId: "231",
        homeName: scheduledName,
        awayName: "Pattani FC",
        teamAliases: aliasesFor("flashscore", providerName, "Pattani"),
        kickoffAt: "2026-12-09T11:00:00Z",
      },
      signal(),
    );
    assert.equal(events?.[0]?.player, "Scorer", scheduledName);
  }
});

test("reads a separate Flashscore Cup shootout only for a matching kickoff and match score", async (t) => {
  const cup = {
    ...fixture,
    competition: "Thai League Cup",
    kickoffAt: "2026-12-09T11:00:00.000Z",
    homeName: "Songkhla FC",
    awayName: "Pattani FC",
    teamAliases: aliasesFor("flashscore", "Songkhla", "Pattani"),
  };
  const listing =
    '<h4>THAILAND: League Cup</h4><span>Penalties</span>Songkhla - Pattani <a href="/match/EoW1onVp/">0-0</a><br />';
  const summary =
    "<h4>Extra Time: <b>0-0</b></h4><h4>Penalties: <b>5-4</b></h4>";
  let content = summary;
  let kickoff = "09.12.2026 12:00";
  t.mock.method(
    globalThis,
    "fetch",
    (url: URL) =>
      new Response(
        url.pathname === "/"
          ? listing
          : `<title>SON 0-0 PAT | Songkhla - Pattani</title><div class="detail">After Extra Time</div><div class="detail">${kickoff}</div><div id="detail-tab-content">${content}</div></body>`,
      ),
  );
  const read = (score = { home: 0, away: 0 }) =>
    readFlashscoreCupShootout(cup, score, signal());
  assert.deepEqual(await read(), { homePens: 5, awayPens: 4 });
  assert.equal(await read({ home: 1, away: 1 }), null);
  content += "<h4>Penalties: <b>6-5</b></h4>";
  assert.equal(await read(), null);
  content = summary;
  kickoff = "09.12.2026 12:30";
  assert.equal(await read(), null);
});
