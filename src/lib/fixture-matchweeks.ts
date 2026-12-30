import { BANGKOK_TIME_ZONE } from "./thai-football-month.ts";

type FixtureProgress = {
  matchweek: number;
  status: string;
  kickoffAt: string | null;
};

export type FixtureRound<T> = {
  id: string;
  gameweek: number | "makeup";
  fixtures: T[];
};

const bangkokDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: BANGKOK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Group the public calendar only. Each fixture keeps its scoring matchweek. */
export function groupFixtureRounds<T extends FixtureProgress>(
  fixtures: readonly T[],
) {
  const dated = fixtures.map((fixture) => {
    const kickoff = fixture.kickoffAt
      ? Date.parse(fixture.kickoffAt)
      : Infinity;
    // A postponed or unconfirmed fixture can retain an obsolete kickoff.
    const confirmed = ["scheduled", "live", "finished"].includes(
      fixture.status,
    );
    const day =
      confirmed && Number.isFinite(kickoff)
        ? bangkokDate.format(kickoff)
        : null;
    return { fixture, kickoff, day };
  });
  const starts = new Map<number, string>();
  for (const {
    fixture: { matchweek },
    day,
  } of dated) {
    const start = starts.get(matchweek);
    if (day && (!start || day < start)) starts.set(matchweek, day);
  }

  const boundaries = [...starts].sort(([a], [b]) => b - a);
  const regular = new Map<number, T[]>();
  const makeup = new Map<number, T[]>();
  for (const { fixture, day } of dated.sort((a, b) => a.kickoff - b.kickoff)) {
    // All earlier rounds playing in the same gap share one stop in the selector.
    const after = day
      ? boundaries.find(
          ([week, start]) => week > fixture.matchweek && start <= day,
        )?.[0]
      : undefined;
    const groups = after === undefined ? regular : makeup;
    const key = after ?? fixture.matchweek;
    const group = groups.get(key) ?? [];
    group.push(fixture);
    groups.set(key, group);
  }
  const rounds: FixtureRound<T>[] = [];
  for (const [week, normal] of [...regular].sort(([a], [b]) => a - b)) {
    const deferred = makeup.get(week);
    rounds.push({ id: `gw-${week}`, gameweek: week, fixtures: normal });
    if (deferred)
      rounds.push({
        id: `makeup-after-${week}`,
        gameweek: "makeup",
        fixtures: deferred,
      });
  }
  return rounds;
}

export function getInitialFixtureRoundIndex(
  rounds: readonly FixtureRound<FixtureProgress>[],
  now: number,
) {
  const today = bangkokDate.format(now);
  let latestFinished = 0;
  let latestToday: { index: number; kickoff: number } | undefined;
  let next: { index: number; kickoff: number } | undefined;
  for (const [index, round] of rounds.entries()) {
    for (const { status, kickoffAt } of round.fixtures) {
      if (status === "live") return index;
      if (status === "finished") latestFinished = index;
      if (!kickoffAt || (status !== "scheduled" && status !== "finished"))
        continue;
      const kickoff = Date.parse(kickoffAt);
      if (
        kickoff <= now &&
        (!latestToday || kickoff > latestToday.kickoff) &&
        bangkokDate.format(kickoff) === today
      ) {
        latestToday = { index, kickoff };
      } else if (
        status === "scheduled" &&
        kickoff > now &&
        (!next || kickoff < next.kickoff)
      ) {
        next = { index, kickoff };
      }
    }
  }
  return latestToday?.index ?? next?.index ?? latestFinished;
}
