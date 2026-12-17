import assert from "node:assert/strict";
import test from "node:test";
import { readHalaScore } from "./halascore.ts";
import type { ProviderMatchEvidence } from "./inspection-evidence.ts";
import type { ProviderDiagnostic, ProviderFixture } from "./providers.ts";
import { aliasesFor } from "./team-identity.test-support.ts";

const observed = "2026-12-09T11:43:36Z";
const kickoffAt = "2026-12-09T11:00:00Z";
const fixture: ProviderFixture = {
  id: "cup-first-round",
  competition: "League Cup",
  organizerTournamentId: "231",
  kickoffAt,
  status: "scheduled",
  homeName: "Mahasarakham CC FC",
  awayName: "Singha Chiangrai United",
  teamAliases: aliasesFor(
    "halascore",
    "Mahasarakham United",
    "Chiangrai United",
  ),
};
const origin = "https://halascore.com";
const boardPath = "/en/matches/Thailand/2026-12-09";
const detailPath = "/en/games/mahasarakham-united-vs-chiangrai-united-1649454/";
const entry = {
  "@type": "SportsEvent",
  sport: "Football",
  organizer: { name: "Thailand League Cup" },
  startDate: kickoffAt,
  homeTeam: { name: "Mahasarakham United" },
  awayTeam: { name: "Chiangrai United" },
  homeTeamScore: "1",
  awayTeamScore: "0",
};

function board(path = detailPath) {
  return `<div class="league-block" data-competition-collapse-key="thailand-league-cup-2026"><table>
    <tr onclick="window.open('${path}', '_blank')" data-match-live="true">
      <td>43&#x27;</td><td><span class="team-name ">Mahasarakham United</span></td><td>1–0</td>
      <td><span class="team-name">Chiangrai United</span></td>
    </tr></table></div>`;
}

function detail(data = entry, clock = "43&#x27;") {
  return `<link rel="canonical" href="${origin + detailPath}">
    <script type="application/ld+json">${JSON.stringify(data)}</script>
    <div class="match-header-center">
      <div class="match-header-status match-header-status--live">${clock}</div>
      <div class="match-header-scoreline match-header-scoreline--live"><span>1</span><span>-</span><span>0</span></div>
    </div><article></article>
    <section id="commentary" class="py-4">
      <div class="event-container home-event"><div class="event-time">18'</div>
        <div class="event-content text-center"><i class="fas fa-futbol"></i> Goal
          <span class="badge bg-secondary">Penalty</span><div>Scorer: Chitchanok</div>
        </div></div>
      <div class="event-container away-event"><div class="event-time">42'</div>
        <div class="event-content text-center"><i class="fas fa-square text-warning"></i> Yellow Card
          <div>Player A.</div>
        </div></div>
      <div class="event-container away-event"><div class="event-time">45+2'</div>
        <div class="event-content text-center"><i class="fas fa-square text-danger"></i> Red Card
          <div>Player B.</div>
        </div></div>
    </section>`;
}

function html(body: string, options: Record<string, string> = {}) {
  return new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      date: new Date(observed).toUTCString(),
      ...options,
    },
  });
}

test("HalaScore inspects a verified scheduled match without exposing a premature score", async (t) => {
  const beforeKickoff = new Date("2026-12-09T10:45:00Z");
  t.mock.timers.enable({ apis: ["Date"], now: beforeKickoff });
  let age = "0";
  t.mock.method(globalThis, "fetch", (url: URL) =>
    html(
      url.pathname === boardPath
        ? board().replace('data-match-live="true"', 'data-match-live="false"')
        : detail(entry, "Scheduled"),
      { date: beforeKickoff.toUTCString(), age },
    ),
  );
  const inspectMatches: ProviderMatchEvidence[] = [];
  const diagnostics: ProviderDiagnostic[] = [];
  const inspect = (match: ProviderMatchEvidence) => inspectMatches.push(match);
  const signal = () => new AbortController().signal;
  assert.equal(await readHalaScore(fixture, signal()), null);
  assert.equal(
    await readHalaScore(fixture, signal(), diagnostics, inspect),
    null,
  );
  assert.equal(diagnostics.at(-1)?.reason, "no-playing-phase");
  assert.deepEqual(inspectMatches, [
    {
      home: "Mahasarakham United",
      away: "Chiangrai United",
      kickoffAt: Date.parse(kickoffAt),
      observedAt: beforeKickoff.getTime(),
    },
  ]);
  age = "120";
  assert.equal(
    await readHalaScore(fixture, signal(), diagnostics, inspect),
    null,
  );
  assert.equal(diagnostics.at(-1)?.reason, "stale-data");
  assert.equal(inspectMatches.length, 1);
});

test("HalaScore evidence preserves the listing spelling when the exact detail matches", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(observed) });
  let published = detail({ ...entry, awayTeam: { name: "Unrelated FC" } });
  t.mock.method(globalThis, "fetch", (url: URL) =>
    html(
      url.pathname === boardPath
        ? board().replace("Chiangrai United", "Chiangrai FC")
        : published,
    ),
  );
  const evidence: ProviderMatchEvidence[] = [];
  const read = () =>
    readHalaScore(fixture, new AbortController().signal, [], (match) =>
      evidence.push(match),
    );
  assert.equal(await read(), null);
  assert.deepEqual(evidence, []);
  published = detail();
  assert.equal(await read(), null);
  assert.deepEqual(evidence, [
    {
      home: "Mahasarakham United",
      away: "Chiangrai FC",
      kickoffAt: Date.parse(kickoffAt),
      observedAt: Date.parse(observed),
      teamMismatch: true,
    },
  ]);
});

test("HalaScore discovers the FA Cup before applying score coverage", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(observed) });
  const cupFixture = {
    ...fixture,
    competition: "Chang FA Cup",
    organizerTournamentId: "230",
  };
  const paths: string[] = [];
  let listing = board()
    .replace("thailand-league-cup-2026", "thailand-fa-cup-2026")
    .replace(
      "window.open",
      "if (!event.target.closest('a,button')) window.open",
    )
    .replace("'_blank')", "'_blank', 'noopener')")
    .replace(
      '<span class="team-name ">Mahasarakham United</span>',
      '<a class="team-name text-reset">Mahasarakham United</a>',
    );
  t.mock.method(globalThis, "fetch", (url: URL) => {
    paths.push(url.pathname);
    if (url.pathname === detailPath)
      return html(detail({ ...entry, organizer: { name: "Thailand FA Cup" } }));
    return html(
      url.pathname === boardPath ? listing : "<main>No matches</main>",
    );
  });
  const diagnostics: ProviderDiagnostic[] = [];
  const evidence: ProviderMatchEvidence[] = [];
  const inspect = () =>
    readHalaScore(
      cupFixture,
      new AbortController().signal,
      diagnostics,
      (match) => evidence.push(match),
    );
  assert.equal(
    await readHalaScore(cupFixture, new AbortController().signal),
    null,
  );
  assert.equal(paths.length, 0);
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.at(-1)?.reason, "unsupported-competition");
  assert.equal(evidence[0].away, "Chiangrai United");
  assert.ok(paths.includes("/en/matches/World/2026-12-09"));

  paths.length = 0;
  listing = "<main>No matches</main>";
  assert.equal(await inspect(), null);
  assert.equal(diagnostics.at(-1)?.reason, "match-not-found");
  assert.equal(paths.length, 2);
  assert.equal(evidence.length, 1);
});

test("reads only the verified HalaScore match and shares a board per poll", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(observed) });
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", (url: URL, init: RequestInit) => {
    urls.push(url.href);
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.equal(init.cache, "no-store");
    return html(url.pathname === boardPath ? board() : detail());
  });
  const signal = new AbortController().signal;
  const [first, second] = await Promise.all([
    readHalaScore(fixture, signal),
    readHalaScore(fixture, signal),
  ]);
  assert.deepEqual(first, second);
  assert.deepEqual(urls, [
    origin + boardPath,
    origin + detailPath,
    origin + detailPath,
  ]);
  assert.equal(first?.source, "halascore");
  assert.equal(first?.observedAt, Date.parse(observed));
  assert.deepEqual(
    [first?.phase, first?.minute, first?.home, first?.away],
    ["live", 43, 1, 0],
  );
  assert.deepEqual(
    first?.events?.map(({ kind, team, minute, detail, player }) => [
      kind,
      team,
      minute,
      detail,
      player,
    ]),
    [
      ["goal", "home", "18", "penalty", "Chitchanok"],
      ["yellow-card", "away", "42", undefined, "Player A."],
      ["red-card", "away", "45+2", undefined, "Player B."],
    ],
  );
});

test("credits the reported beneficiary side for a HalaScore own goal", async (t) => {
  const time = new Date("2026-12-09T12:14:00Z");
  t.mock.timers.enable({ apis: ["Date"], now: time });
  const match = detail({ ...entry, awayTeamScore: "1" }, "53&#x27;")
    .replace(
      "<span>1</span><span>-</span><span>0</span>",
      "<span>1</span><span>-</span><span>1</span>",
    )
    .replace(
      "</section>",
      `<div class="event-container away-event">
      <div class="event-time">52'</div>
      <div class="event-detail w-100"><div class="team-name fw-bold mb-1 text-center w-100">Chiangrai United</div>
        <div class="event-content text-center">
          <i class="fas fa-futbol"></i> Own Goal <div>Scorer: Savio Maciel</div>
        </div>
      </div>
    </div></section>`,
    );
  t.mock.method(globalThis, "fetch", (url: URL) =>
    html(url.pathname === boardPath ? board() : match, {
      date: time.toUTCString(),
    }),
  );
  const result = await readHalaScore(fixture, new AbortController().signal);
  const goal = result?.events?.find((event) => event.detail === "own-goal");
  assert.equal(goal?.kind, "goal");
  assert.equal(goal?.minute, "52");
  assert.equal(goal?.player, "Savio Maciel");
  assert.equal(goal?.team, "away");
});

test("rejects foreign and ambiguous paths, kickoff and score differences, stale pages and unverified phases", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(observed) });
  let listing = board();
  let page = detail();
  let headers: Record<string, string> = {};
  t.mock.method(globalThis, "fetch", (url: URL) =>
    html(url.pathname === boardPath ? listing : page, headers),
  );
  const read = (game = fixture) =>
    readHalaScore(game, new AbortController().signal);
  for (listing of [
    board("https://example.test/en/games/unsafe-12345/"),
    board().replace('data-match-live="true"', 'data-match-live="false"'),
    board().replace(
      "</table>",
      /<tr[\s\S]*?<\/tr>/.exec(board("/en/games/duplicate-12345/"))?.[0] +
        "</table>",
    ),
  ])
    assert.equal(await read(), null);
  listing = board();
  for (page of [
    detail({ ...entry, startDate: "2026-12-09T11:30:00Z" }),
    detail({ ...entry, organizer: { name: "Friendly" } }),
    detail({ ...entry, awayTeam: entry.homeTeam }),
    detail({ ...entry, homeTeamScore: "2" }),
    detail().replace('rel="canonical"', 'rel="alternate"'),
    detail(entry, "FT"),
    detail(entry, "Penalty shootout"),
    detail(entry, "117&#x27;"),
  ])
    assert.equal(await read(), null);
  page = detail(entry, "45+2&#x27;");
  assert.equal((await read())?.stoppageMinute, "45+2");
  page = detail(entry, "HT");
  assert.equal((await read())?.phase, "halftime");
  headers = { age: "120" };
  assert.equal(await read(), null);
  headers = { date: "Wed, 09 Dec 2026 11:40:00 GMT" };
  assert.equal(await read(), null);
  headers = {};
  assert.equal(await read({ ...fixture, status: "finished" }), null);
  assert.equal(
    await read({
      ...fixture,
      competition: "Thai League 1",
      organizerTournamentId: undefined,
    }),
    null,
  );
});
