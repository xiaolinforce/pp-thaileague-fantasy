import { BANGKOK_TIME_ZONE } from "./thai-football-month.ts";

type FixtureProgress = {
  matchweek: number;
  status: string;
  kickoffAt: string | null;
};

const bangkokDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: BANGKOK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getInitialFixtureMatchweek(
  fixtures: readonly FixtureProgress[],
  now: number,
) {
  const today = bangkokDate.format(now);
  let first: number | null = null;
  let live: number | null = null;
  let latestFinished: number | null = null;
  let latestToday: { matchweek: number; kickoff: number } | null = null;
  let next: { matchweek: number; kickoff: number } | null = null;

  for (const { matchweek, status, kickoffAt } of fixtures) {
    first = Math.min(first ?? matchweek, matchweek);

    if (status === "live") {
      live = Math.min(live ?? matchweek, matchweek);
    } else if (status === "finished") {
      latestFinished = Math.max(latestFinished ?? matchweek, matchweek);
    }

    if (!kickoffAt || (status !== "scheduled" && status !== "finished"))
      continue;

    const kickoff = Date.parse(kickoffAt);
    if (
      kickoff <= now &&
      (!latestToday ||
        kickoff > latestToday.kickoff ||
        (kickoff === latestToday.kickoff &&
          matchweek < latestToday.matchweek)) &&
      bangkokDate.format(kickoff) === today
    ) {
      latestToday = { matchweek, kickoff };
    } else if (
      status === "scheduled" &&
      kickoff >= now &&
      (!next ||
        kickoff < next.kickoff ||
        (kickoff === next.kickoff && matchweek < next.matchweek))
    ) {
      next = { matchweek, kickoff };
    }
  }

  return (
    live ?? latestToday?.matchweek ?? next?.matchweek ?? latestFinished ?? first
  );
}
