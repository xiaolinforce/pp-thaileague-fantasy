import assert from "node:assert/strict";
import test from "node:test";
import { readFotMob, readSoccerVista } from "./extra-pages.ts";
import type { ProviderFixture } from "./providers.ts";

const fixture: ProviderFixture = {
  id: "match-1",
  competition: "Thai League 1",
  homeName: "Singha Chiangrai United",
  awayName: "Ayutthaya United",
  kickoffAt: "2025-02-02T18:00:00+07:00",
  status: "scheduled",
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

function fotMobPage(allMatches: unknown[]) {
  const data = { props: { pageProps: { fixtures: { allMatches } } } };
  return new Response(
    `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`,
  );
}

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

const event = {
  "@type": "SportsEvent",
  name: "Chiangrai Utd vs Ayutthaya United",
  startDate: utcTime,
  url: "https://www.soccervista.com/event/chiangrai-utd-ayutthaya-united/Ab12/",
};

function structured(data: unknown) {
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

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
