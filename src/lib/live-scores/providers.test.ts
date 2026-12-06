import assert from "node:assert/strict";
import test from "node:test";
import {
  readSportScore,
  readThaiLeague,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers.ts";

const fixture: ProviderFixture = {
  id: "schedule-123",
  kickoffAt: "2020-12-05T11:30:00Z",
  status: "scheduled",
  homeName: "MAHASARAKHAM CC FC",
  awayName: "Police Tero FC",
  competition: "Thai League 2",
  organizerMatchId: "37775",
  organizerTournamentId: "226",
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
const official = {
  id: 37775,
  tournament_id: 226,
  start_date: "2020-12-05",
  start_time: "18:30",
  home_team_name_en: fixture.homeName,
  away_team_name_en: fixture.awayName,
  is_cancel: false,
  match_status: 2,
  home_goal_count: 1,
  away_goal_count: 0,
  home_penalty_goal_count: 0,
  away_penalty_goal_count: 0,
};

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

test("requires exact organizer identity and kickoff; distinguishes score confirmation from a verified finished result", async (t) => {
  let fields: Record<string, unknown> = {};
  t.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.pathname, "/thaileague/api/match-day-match-public/37775/");
    return Response.json({ ...official, ...fields });
  });
  const read = () => readThaiLeague(fixture, new AbortController().signal);
  assert.equal((await read())?.phase, "finished");
  assert.equal((await read())?.homePens, undefined);
  fields = {
    home_goal_count: 1,
    away_goal_count: 1,
    home_penalty_goal_count: 4,
    away_penalty_goal_count: 5,
  };
  assert.equal((await read())?.awayPens, 5);
  fields = { match_status: 1 };
  assert.equal((await read())?.scoreOnly, true);
  for (fields of [
    { match_status: 1, home_goal_count: 0 },
    { match_status: 0 },
    { match_status: 9 },
    { is_cancel: true },
    { start_time: "12:00" },
    { id: 1 },
    { tournament_id: 224 },
    { home_team_name_en: fixture.awayName },
    { home_goal_count: null },
  ])
    assert.equal(await read(), null);
  assert.equal(
    await readThaiLeague(
      { ...fixture, organizerMatchId: "../37775" },
      new AbortController().signal,
    ),
    null,
  );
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
      readThaiLeague(fixture, signal, a),
      readThaiLeague(fixture, signal, b),
    ]),
    [null, null],
  );
  assert.equal(calls, 1);
  assert.deepEqual(a, [{ stage: "match", reason: "network-error" }]);
  assert.deepEqual(b, a);

  issue = "json";
  const invalid: ProviderDiagnostic[] = [];
  assert.equal(
    await readThaiLeague(fixture, new AbortController().signal, invalid),
    null,
  );
  assert.deepEqual(invalid, [{ stage: "match", reason: "invalid-json" }]);

  issue = "timeout";
  const timedOut: ProviderDiagnostic[] = [];
  const controller = new AbortController();
  const pending = readThaiLeague(fixture, controller.signal, timedOut);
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
