import type { FantasyGameweekLifecycleStatus } from "./gameweek-context.ts";
import { getDeadline, isBeforeDeadline } from "./rules.ts";

export type FixtureScheduleStatus = "scheduled" | "postponed" | "time_tbc";

type FixtureSchedule = {
  id: string;
  kickoffAt: Date | null;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
};

type FixtureSchedulePlan =
  | {
      ok: true;
      deadlineAt: Date;
      deadlineEffect: "unchanged" | "changed" | "preserved";
    }
  | {
      ok: false;
      code:
        | "missing_fixture"
        | "fixture_started"
        | "invalid_kickoff"
        | "unchanged"
        | "no_first_kickoff"
        | "deadline_would_close";
    };

function firstKickoff(fixtures: readonly FixtureSchedule[]) {
  let first: Date | null = null;
  for (const { status, kickoffAt } of fixtures) {
    if (!kickoffAt || !["scheduled", "live", "finished"].includes(status))
      continue;
    if (!first || kickoffAt < first) first = kickoffAt;
  }
  return first;
}

export function isFixtureScheduleEditable(
  fixture: Omit<FixtureSchedule, "id">,
  now: Date,
) {
  return (
    ["scheduled", "postponed", "time_tbc"].includes(fixture.status) &&
    fixture.homeScore === null &&
    fixture.awayScore === null &&
    (fixture.status !== "scheduled" ||
      !fixture.kickoffAt ||
      isBeforeDeadline(fixture.kickoffAt, now))
  );
}

export function planFixtureSchedule({
  fixtures,
  fixtureId,
  kickoffAt,
  status,
  gameweekStatus,
  deadlineAt,
  now,
}: {
  fixtures: readonly FixtureSchedule[];
  fixtureId: string;
  kickoffAt: Date | null;
  status: FixtureScheduleStatus;
  gameweekStatus: FantasyGameweekLifecycleStatus;
  deadlineAt: Date;
  now: Date;
}): FixtureSchedulePlan {
  const fixture = fixtures.find(({ id }) => id === fixtureId);
  if (!fixture) return { ok: false, code: "missing_fixture" };
  if (!isFixtureScheduleEditable(fixture, now)) {
    return { ok: false, code: "fixture_started" };
  }

  if (
    status === "scheduled"
      ? !kickoffAt || !isBeforeDeadline(kickoffAt, now)
      : kickoffAt !== null
  ) {
    return { ok: false, code: "invalid_kickoff" };
  }
  if (
    status === fixture.status &&
    kickoffAt?.getTime() === fixture.kickoffAt?.getTime()
  ) {
    return { ok: false, code: "unchanged" };
  }

  const previousFirst = firstKickoff(fixtures);
  const nextFirst = firstKickoff(
    fixtures.map((candidate) =>
      candidate.id === fixture.id
        ? { ...fixture, kickoffAt, status }
        : candidate,
    ),
  );
  const firstChanged = previousFirst?.getTime() !== nextFirst?.getTime();
  const canMoveDeadline =
    gameweekStatus === "planned" ||
    (gameweekStatus === "open" && isBeforeDeadline(deadlineAt, now));
  if (!canMoveDeadline) {
    return {
      ok: true,
      deadlineAt,
      deadlineEffect: firstChanged ? "preserved" : "unchanged",
    };
  }
  if (!nextFirst) return { ok: false, code: "no_first_kickoff" };
  if (!firstChanged)
    return { ok: true, deadlineAt, deadlineEffect: "unchanged" };

  const nextDeadline = getDeadline(nextFirst);
  if (gameweekStatus === "open" && !isBeforeDeadline(nextDeadline, now)) {
    return { ok: false, code: "deadline_would_close" };
  }

  return {
    ok: true,
    deadlineAt: nextDeadline,
    deadlineEffect:
      nextDeadline.getTime() === deadlineAt.getTime() ? "unchanged" : "changed",
  };
}
