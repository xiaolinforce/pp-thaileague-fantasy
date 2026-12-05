import assert from "node:assert/strict";
import test from "node:test";
import { planFixtureSchedule } from "./fixture-schedule.ts";

const now = new Date("2026-12-05T09:00:00Z");
const firstKickoff = new Date("2026-12-05T11:00:00Z");
const secondKickoff = new Date("2026-12-05T12:00:00Z");
const laterKickoff = new Date("2026-12-06T11:00:00Z");
const deadlineAt = new Date("2026-12-05T09:30:00Z");
const nextDeadline = new Date("2026-12-05T10:30:00Z");

function fixture(id: string, kickoffAt: Date | null, status = "scheduled") {
  return { id, kickoffAt, status, homeScore: null, awayScore: null };
}

const first = fixture("first", firstKickoff);
const second = fixture("second", secondKickoff);
const update = {
  fixtures: [first, second],
  fixtureId: first.id,
  kickoffAt: laterKickoff,
  status: "scheduled",
  gameweekStatus: "planned",
  deadlineAt,
  now,
} as const;

test("uses the new first kickoff to update a planned or still-open deadline", () => {
  for (const gameweekStatus of ["planned", "open"] as const) {
    assert.deepEqual(planFixtureSchedule({ ...update, gameweekStatus }), {
      ok: true,
      deadlineAt: nextDeadline,
      deadlineEffect: "changed",
    });
  }
});

test("leaves the stored deadline in place when fixtures share the first kickoff", () => {
  assert.deepEqual(
    planFixtureSchedule({
      ...update,
      fixtures: [first, { ...second, kickoffAt: firstKickoff }],
    }),
    { ok: true, deadlineAt, deadlineEffect: "unchanged" },
  );
});

test("ignores cancelled, postponed and unconfirmed fixtures when finding the first kickoff", () => {
  assert.deepEqual(
    planFixtureSchedule({
      ...update,
      fixtures: [
        first,
        second,
        fixture("cancelled", now, "cancelled"),
        fixture("postponed", now, "postponed"),
        fixture("time_tbc", now, "time_tbc"),
      ],
      kickoffAt: null,
      status: "postponed",
    }),
    { ok: true, deadlineAt: nextDeadline, deadlineEffect: "changed" },
  );
});

test("requires a dated fixture when postponing the last confirmed match before the deadline", () => {
  assert.deepEqual(
    planFixtureSchedule({
      ...update,
      fixtures: [first, fixture("second", null, "time_tbc")],
      kickoffAt: null,
      status: "postponed",
    }),
    { ok: false, code: "no_first_kickoff" },
  );
});

test("preserves historical deadlines and never reopens team editing", () => {
  for (const gameweekStatus of [
    "open",
    "locked",
    "provisional",
    "final",
  ] as const) {
    assert.deepEqual(
      planFixtureSchedule({
        ...update,
        fixtures: [fixture(first.id, null, "postponed"), second],
        kickoffAt: firstKickoff,
        gameweekStatus,
        deadlineAt: now,
      }),
      { ok: true, deadlineAt: now, deadlineEffect: "preserved" },
    );
  }
});

test("rejects an edit that would immediately close an open Gameweek", () => {
  assert.deepEqual(
    planFixtureSchedule({
      ...update,
      gameweekStatus: "open",
      kickoffAt: new Date("2026-12-05T10:30:00Z"),
    }),
    { ok: false, code: "deadline_would_close" },
  );
});

test("rejects an ineligible fixture or one with result evidence", () => {
  for (const fixture of [
    { ...first, status: "live" },
    { ...first, status: "finished" },
    { ...first, status: "cancelled" },
    { ...first, kickoffAt: now },
    { ...first, homeScore: 0 },
  ]) {
    assert.deepEqual(
      planFixtureSchedule({ ...update, fixtures: [fixture, second] }),
      {
        ok: false,
        code: "fixture_started",
      },
    );
  }
});

test("rejects invalid times and an unchanged schedule", () => {
  for (const kickoffAt of [null, now, new Date(NaN)]) {
    assert.deepEqual(planFixtureSchedule({ ...update, kickoffAt }), {
      ok: false,
      code: "invalid_kickoff",
    });
  }
  assert.deepEqual(planFixtureSchedule({ ...update, status: "time_tbc" }), {
    ok: false,
    code: "invalid_kickoff",
  });
  assert.deepEqual(
    planFixtureSchedule({ ...update, kickoffAt: firstKickoff }),
    {
      ok: false,
      code: "unchanged",
    },
  );
});
