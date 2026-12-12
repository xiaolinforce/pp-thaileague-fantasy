import test from "node:test";
import assert from "node:assert/strict";
import {
  canEditMatchStats,
  matchStatsRevision,
  MatchImportError,
  prepareMatchImport,
  preparePlayerMatchStats,
  type MatchRosterPlayer,
} from "./match-import.ts";
const roster: MatchRosterPlayer[] = ["home", "away"].flatMap((side) =>
  Array.from({ length: 12 }, (_, index) => ({
    fantasyPlayerId: `${side}-${index}`,
    name: `${side}-${index}`,
    nameEn: `${side}-${index}`,
    nameTh: null,
    position: index === 0 ? "goalkeeper" : "midfielder",
    side: side as "home" | "away",
  })),
);
function report() {
  return {
    fixtureId: "fixture",
    homeScore: 1,
    awayScore: 0,
    sources: ["https://example.org/report"],
    events: ["14' own goal away-4"],
    uncertainties: [],
    players: roster.map((p, i) => ({
      fantasyPlayerId: p.fantasyPlayerId,
      minutes: i % 12 === 11 ? 0 : 90,
      goalsConcededWhilePlaying: p.side === "away" && i % 12 !== 11 ? 1 : 0,
      ownGoals: p.fantasyPlayerId === "away-4" ? 1 : 0,
      yellowCards: i === 11 ? 1 : 0,
      saves: p.position === "goalkeeper" ? 4 : undefined,
      sourceAssists: i === 1 ? 1 : 0,
      fantasyAssists: i === 1 ? 0 : null,
    })),
  };
}
function prepare(payload: ReturnType<typeof report>) {
  return prepareMatchImport("fixture", JSON.stringify(payload), roster);
}

function correction(playerId: string, status = "final") {
  const updatedAt = new Date("2026-01-02T12:00:00Z");
  const saved = prepare(report()).payload.players.map((p) => ({
    ...p,
    updatedAt,
  }));
  const player = saved.find((p) => p.fantasyPlayerId === playerId)!;
  const form = new FormData();
  for (const [key, value] of Object.entries(player)) {
    form.set(key, String(value ?? ""));
  }
  form.set(
    "statsRevision",
    matchStatsRevision(status, 1, 0, updatedAt.toISOString()),
  );
  return {
    form,
    saved,
    submit: () =>
      preparePlayerMatchStats(form, roster, saved, status, report()),
  };
}

test("only completed fixtures with a result in scored Gameweeks can be corrected", () => {
  const now = new Date("2026-01-02T12:00:00Z");
  const fixture = {
    status: "finished",
    kickoffAt: now,
    homeScore: 0,
    awayScore: 0,
  };
  for (const status of ["provisional", "final"]) {
    assert.equal(canEditMatchStats(fixture, status, now), true);
    for (const invalid of [
      { status: "live" },
      { kickoffAt: null },
      { kickoffAt: new Date(+now + 1) },
      { homeScore: null },
      { awayScore: null },
    ])
      assert.equal(
        canEditMatchStats({ ...fixture, ...invalid }, status, now),
        false,
      );
  }
  assert.equal(canEditMatchStats(fixture, "open", now), false);
});

test("single-player edits respect the result, own goals, assists and minimum appearances", () => {
  for (const [id, key, value] of [
    ["home-1", "goals", "1"],
    ["away-4", "ownGoals", "0"],
    ["home-1", "fantasyAssists", "2"],
    ["home-2", "minutes", "0"],
  ]) {
    const { form, submit } = correction(id);
    form.set(key, value);
    assert.throws(submit, /appearances/);
  }
  const incomplete = correction("home-1");
  incomplete.saved.pop();
  assert.throws(incomplete.submit, /full match roster/);
});

test("single-player edits enforce the same bounds and registration rules as batch reports", () => {
  for (const [id, key, value] of [
    ["home-11", "goals", "1"],
    ["home-0", "penaltySaves", "5"],
    ["home-1", "goalsConcededWhilePlaying", "1"],
    ["home-1", "minutes", "121"],
    ["home-1", "goals", ""],
  ]) {
    const { form, submit } = correction(id);
    form.set(key, value);
    assert.throws(
      submit,
      (e) => e instanceof MatchImportError && !!e.messageTh && !!e.message,
    );
  }
  const { form, saved } = correction("home-1");
  const changedRoster = roster.map((p) => ({
    ...p,
    registered: p.fantasyPlayerId !== "home-1",
  }));
  assert.throws(
    () =>
      preparePlayerMatchStats(form, changedRoster, saved, "final", report()),
    /registration/,
  );
});

test("stale player or lifecycle revisions require a reload", () => {
  const { form, submit, saved } = correction("home-1");
  assert.throws(
    () => preparePlayerMatchStats(form, roster, saved, "provisional", report()),
    /Reload/,
  );
  saved.find((p) => p.fantasyPlayerId === "home-1")!.updatedAt = new Date(0);
  assert.throws(submit, /Reload/);
  form.delete("statsRevision");
  assert.throws(submit, /Reload/);
});

test("valid corrections recalculate points and allow clearing Fantasy assists and unused substitute cards", () => {
  const { form, submit } = correction("home-1");
  form.set("fantasyAssists", "");
  assert.equal(submit().stats.fantasyAssists, null);
  assert.equal(submit().points.breakdown.assists, 3);
  const unused = correction("home-11");
  unused.form.set("yellowCards", "0");
  assert.equal(unused.submit().points.total, 0);
});

test("provisional entries can be partial without exceeding the published score", () => {
  const { saved, form, submit } = correction("home-1", "provisional");
  saved.length = 0;
  form.set("statsRevision", matchStatsRevision("provisional", 1, 0));
  assert.equal(submit().stats.minutes, 90);
  form.set("goals", "2");
  assert.throws(submit, /goals/);
});
test("batch preview uses explicit assist decision, actual saves, own goals and unused substitute cards", () => {
  const { rows } = prepare(report());
  const points = (id: string) =>
    rows.find((r) => r.fantasyPlayerId === id)?.points;
  assert.equal(points("home-1")?.breakdown.assists, 0);
  assert.equal(points("home-0")?.total, 7);
  assert.equal(points("home-11")?.total, -1);
  assert.equal(points("away-4")?.breakdown.ownGoals, -2);
});
test("batch validation rejects mismatched totals, duplicate and missing players, and missing GK saves", () => {
  const mismatched = report();
  mismatched.awayScore = 1;
  assert.throws(() => prepare(mismatched), /goals/);
  const duplicate = report();
  duplicate.players[0] = duplicate.players[1];
  assert.throws(() => prepare(duplicate), /duplicate/);
  const missing = report();
  missing.players.pop();
  assert.throws(() => prepare(missing), /full match roster/);
  const keeper = report();
  keeper.players[0].saves = undefined;
  assert.throws(() => prepare(keeper), /saves/);
});
test("batch validation rejects missing minutes, invented on-pitch DNP stats and misspelled fields", () => {
  const payload = report();
  assert.throws(
    () =>
      prepareMatchImport(
        "fixture",
        JSON.stringify({
          ...payload,
          players: payload.players.map((p, i) =>
            i === 11 ? { ...p, minutes: null } : p,
          ),
        }),
        roster,
      ),
    /minutes/,
  );
  payload.players[11].ownGoals = 1;
  assert.throws(() => prepare(payload), /zero-minute/);
  assert.throws(
    () =>
      prepareMatchImport(
        "fixture",
        JSON.stringify({ ...payload, goal: 3 }),
        roster,
      ),
    /Unknown field/,
  );
});

test("report order is stable across retries and a deadline-only registration covers DNP", () => {
  const payload = report();
  const snapshot = roster.map((p) => ({
    ...p,
    registered: p.fantasyPlayerId !== "away-11",
  }));
  assert.deepEqual(
    prepareMatchImport("fixture", JSON.stringify(payload), snapshot).payload,
    prepareMatchImport(
      "fixture",
      JSON.stringify({ ...payload, players: [...payload.players].reverse() }),
      snapshot,
    ).payload,
  );
  payload.players[23].minutes = 1;
  assert.throws(
    () => prepareMatchImport("fixture", JSON.stringify(payload), snapshot),
    /registration/,
  );
});
