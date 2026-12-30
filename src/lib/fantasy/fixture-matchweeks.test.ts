import assert from "node:assert/strict";
import test from "node:test";

import { fixtureScheduleNotice } from "../competition-types.ts";
import {
  getInitialFixtureRoundIndex,
  groupFixtureRounds,
} from "../fixture-matchweeks.ts";

const now = Date.parse("2026-11-03T10:00:00Z");

function initialRound(
  fixtures: Parameters<typeof groupFixtureRounds>[0],
  time: number,
) {
  const rounds = groupFixtureRounds(fixtures);
  return rounds[getInitialFixtureRoundIndex(rounds, time)]?.gameweek ?? null;
}

function match(
  matchweek: number,
  kickoffAt: string | null,
  status = "scheduled",
) {
  return { matchweek, kickoffAt, status };
}

test("groups each gap once across scoring weeks, preserving every fixture and its original week", () => {
  const fixtures = [
    match(7, "2027-01-06T19:00:00+07:00"),
    match(15, "2026-12-26T19:00:00+07:00"),
    match(10, "2027-01-06T18:00:00+07:00"),
    match(7, "2026-10-30T19:00:00+07:00", "finished"),
    match(11, "2026-12-05T19:00:00+07:00", "finished"),
    match(10, "2026-11-27T19:00:00+07:00", "finished"),
    match(7, "2026-12-09T19:00:00+07:00", "finished"),
    match(16, "2027-01-31T18:00:00+07:00"),
    match(7, "2026-12-30T18:00:00+07:00"),
  ];
  const original = structuredClone(fixtures);
  const rounds = groupFixtureRounds(fixtures);
  const withoutEarlierGap = groupFixtureRounds(
    fixtures.filter((_, i) => i !== 6),
  );
  assert.equal(rounds[5].id, withoutEarlierGap[4].id);
  assert.notEqual(rounds[3].id, rounds[5].id);
  assert.deepEqual(
    rounds.map(({ gameweek, fixtures: rows }) => [
      gameweek,
      rows.map((row) => fixtures.indexOf(row)),
    ]),
    [
      [7, [3]],
      [10, [5]],
      [11, [4]],
      ["makeup", [6]],
      [15, [1]],
      ["makeup", [8, 2, 0]],
      [16, [7]],
    ],
  );
  assert.deepEqual(fixtures, original);
  for (const [date, index] of [
    ["2026-12-09T23:59:59", 3],
    ["2026-12-10T00:00:00", 4],
    ["2026-12-26T19:00:00", 4],
    ["2026-12-27T00:00:00", 5],
    ["2027-01-06T19:30:00", 5],
    ["2027-01-07T00:00:00", 6],
  ] as const) {
    assert.equal(
      getInitialFixtureRoundIndex(rounds, Date.parse(date + "+07:00")),
      index,
      date,
    );
  }
});

test("uses Bangkok dates for round starts and retains unconfirmed rows in their original week", () => {
  const fixtures = [
    match(1, "2026-11-02T16:59:59Z"),
    match(1, "2026-11-02T17:00:00Z"),
    match(2, "2026-11-03T11:00:00Z"),
    match(1, null, "postponed"),
    match(1, "2026-11-06T09:00:00Z", "postponed"),
    match(1, "2026-11-06T10:00:00Z", "time_tbc"),
    match(1, "2026-11-06T11:00:00Z", "cancelled"),
    match(3, "2026-11-01T12:00:00Z", "cancelled"),
    match(4, "2026-11-01T12:00:00Z", "postponed"),
    match(5, "2026-11-01T12:00:00Z", "time_tbc"),
  ];
  const rounds = groupFixtureRounds(fixtures);
  assert.deepEqual(
    rounds.map((round) => round.gameweek),
    [1, 2, "makeup", 3, 4, 5],
  );
  assert.deepEqual(rounds[0].fixtures, [
    fixtures[0],
    ...fixtures.slice(4, 7),
    fixtures[3],
  ]);
  assert.deepEqual(rounds[2].fixtures, [fixtures[1]]);
});

test("a finished make-up round after the final Gameweek remains available", () => {
  const fixtures = [
    match(29, "2026-10-01T12:00:00Z", "finished"),
    match(30, "2026-10-08T12:00:00Z", "finished"),
    match(29, "2026-10-10T12:00:00Z", "finished"),
  ];
  assert.equal(initialRound(fixtures, now), "makeup");
});

test("cancelled and unconfirmed fixtures replace earlier kickoffs in both languages", () => {
  assert.deepEqual(fixtureScheduleNotice("cancelled", "th"), {
    label: "ยกเลิก",
    accessibleLabel: "ยกเลิกการแข่งขัน",
  });
  assert.deepEqual(fixtureScheduleNotice("cancelled", "en"), {
    label: "Cancelled",
    accessibleLabel: "Match cancelled",
  });
  assert.deepEqual(fixtureScheduleNotice("time_tbc", "th"), {
    label: "รอยืนยัน",
    accessibleLabel: "รอยืนยันเวลาแข่งขัน",
  });
  assert.deepEqual(fixtureScheduleNotice("time_tbc", "en"), {
    label: "TBC",
    accessibleLabel: "Kickoff time TBC",
  });
  for (const status of ["scheduled", "live", "finished", "postponed"]) {
    assert.equal(fixtureScheduleNotice(status, "th"), null);
    assert.equal(fixtureScheduleNotice(status, "en"), null);
  }
});

test("opens the Gameweek of the next kickoff ahead of a rescheduled fixture", () => {
  assert.equal(
    initialRound(
      [
        {
          matchweek: 7,
          status: "scheduled",
          kickoffAt: "2026-11-20T10:00:00Z",
        },
        { matchweek: 7, status: "postponed", kickoffAt: null },
        {
          matchweek: 8,
          status: "scheduled",
          kickoffAt: "2026-11-07T10:00:00Z",
        },
      ],
      now,
    ),
    8,
  );
});

test("opens a live make-up round ahead of today's results and future kickoffs", () => {
  assert.equal(
    initialRound(
      [
        {
          matchweek: 10,
          status: "scheduled",
          kickoffAt: "2026-11-07T10:00:00Z",
        },
        {
          matchweek: 9,
          status: "finished",
          kickoffAt: "2026-11-03T09:30:00Z",
        },
        { matchweek: 7, status: "live", kickoffAt: "2026-11-03T09:00:00Z" },
      ],
      now,
    ),
    "makeup",
  );
});

test("keeps Prachuap–BG Pathum's Gameweek through the Bangkok match date", () => {
  for (const status of ["scheduled", "finished"]) {
    const fixtures = [
      {
        matchweek: 11,
        status,
        kickoffAt: "2026-12-07T19:00:00+07:00",
      },
      {
        matchweek: 12,
        status: "scheduled",
        kickoffAt: "2026-12-12T18:00:00+07:00",
      },
    ];

    assert.equal(
      initialRound(fixtures, Date.parse("2026-12-07T23:59:59+07:00")),
      11,
      status,
    );
    assert.equal(
      initialRound(fixtures, Date.parse("2026-12-08T00:00:00+07:00")),
      12,
      status,
    );
  }
});

test("prefers the most recent kickoff today over future or inactive fixtures", () => {
  assert.equal(
    initialRound(
      [
        {
          matchweek: 9,
          status: "scheduled",
          kickoffAt: "2026-11-03T09:30:00Z",
        },
        { matchweek: 8, status: "finished", kickoffAt: "2026-11-03T08:00:00Z" },
        {
          matchweek: 10,
          status: "cancelled",
          kickoffAt: "2026-11-03T09:45:00Z",
        },
        {
          matchweek: 11,
          status: "postponed",
          kickoffAt: "2026-11-03T09:50:00Z",
        },
        {
          matchweek: 12,
          status: "scheduled",
          kickoffAt: "2026-11-04T11:00:00Z",
        },
      ],
      now,
    ),
    9,
  );
});

test("falls back to the latest Gameweek with a finished fixture", () => {
  assert.equal(
    initialRound(
      [
        {
          matchweek: 7,
          status: "scheduled",
          kickoffAt: "2026-11-01T10:00:00Z",
        },
        { matchweek: 9, status: "finished", kickoffAt: "2026-11-02T10:00:00Z" },
        { matchweek: 8, status: "finished", kickoffAt: "2026-11-01T10:00:00Z" },
        {
          matchweek: 10,
          status: "time_tbc",
          kickoffAt: "2026-11-07T10:00:00Z",
        },
        {
          matchweek: 11,
          status: "cancelled",
          kickoffAt: "2026-11-07T10:00:00Z",
        },
      ],
      now,
    ),
    9,
  );
});

test("falls back to the first available Gameweek before any results", () => {
  assert.equal(
    initialRound(
      [
        { matchweek: 2, status: "time_tbc", kickoffAt: null },
        { matchweek: 1, status: "time_tbc", kickoffAt: null },
      ],
      now,
    ),
    1,
  );
  assert.equal(initialRound([], now), null);
});
