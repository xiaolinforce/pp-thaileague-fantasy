import assert from "node:assert/strict";
import test from "node:test";

import { fixtureScheduleNotice } from "../competition-types.ts";
import { getInitialFixtureMatchweek } from "../fixture-matchweeks.ts";

const now = Date.parse("2026-11-03T10:00:00Z");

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
    getInitialFixtureMatchweek(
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

test("opens the Gameweek of a live fixture ahead of today's results and future kickoffs", () => {
  assert.equal(
    getInitialFixtureMatchweek(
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
    7,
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
      getInitialFixtureMatchweek(
        fixtures,
        Date.parse("2026-12-07T23:59:59+07:00"),
      ),
      11,
      status,
    );
    assert.equal(
      getInitialFixtureMatchweek(
        fixtures,
        Date.parse("2026-12-08T00:00:00+07:00"),
      ),
      12,
      status,
    );
  }
});

test("prefers the most recent kickoff today over future or inactive fixtures", () => {
  assert.equal(
    getInitialFixtureMatchweek(
      [
        {
          matchweek: 8,
          status: "scheduled",
          kickoffAt: "2026-11-03T09:30:00Z",
        },
        { matchweek: 9, status: "finished", kickoffAt: "2026-11-03T08:00:00Z" },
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
          kickoffAt: "2026-11-03T11:00:00Z",
        },
      ],
      now,
    ),
    8,
  );
});

test("falls back to the latest Gameweek with a finished fixture", () => {
  assert.equal(
    getInitialFixtureMatchweek(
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
    getInitialFixtureMatchweek(
      [
        { matchweek: 2, status: "time_tbc", kickoffAt: null },
        { matchweek: 1, status: "time_tbc", kickoffAt: null },
      ],
      now,
    ),
    1,
  );
  assert.equal(getInitialFixtureMatchweek([], now), null);
});
