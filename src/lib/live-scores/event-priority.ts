import type { LiveMatchEvent, LiveScore } from "./model";

const priority = [
  "fotmob",
  "flashscore",
  "sportscore",
  "halascore",
  "thscore",
] as const;
const kinds: readonly LiveMatchEvent["kind"][] = [
  "goal",
  "yellow-card",
  "red-card",
];
type SupplementalProvider = Exclude<
  (typeof priority)[number],
  "sportscore" | "halascore"
>;
type EventScore = Pick<LiveScore, "home" | "away" | "events" | "eventsSource">;
type SupplementalReports = Partial<
  Record<SupplementalProvider, readonly LiveMatchEvent[] | null>
>;

function eventMinute(event: LiveMatchEvent) {
  if (!event.minute) return Infinity;
  const [minute, stoppage = "0"] = event.minute.split("+");
  return Number(minute) * 100 + Number(stoppage);
}

function namedCount(rows: readonly LiveMatchEvent[]) {
  return rows.filter((row) => row.player.trim()).length;
}

export function selectLiveMatchEvents(
  score: EventScore,
  supplemental: SupplementalReports,
) {
  const reports = {
    sportscore: score.eventsSource === "sportscore" ? score.events : undefined,
    halascore: score.eventsSource === "halascore" ? score.events : undefined,
    ...supplemental,
  };
  const events = kinds.flatMap((kind) => {
    const candidates = priority.map((provider) => {
      const rows =
        reports[provider]?.filter((event) => event.kind === kind) ?? [];
      if (
        kind === "goal" &&
        (rows.filter((event) => event.team === "home").length > score.home ||
          rows.filter((event) => event.team === "away").length > score.away)
      )
        return [];
      return rows;
    });
    // A current report with more player names can cover incidents the higher
    // priority source has yet to publish. Keep a single timeline per kind.
    const fallback = candidates.at(-1) ?? [];
    const bestNamed = candidates.slice(0, -1).reduce((best, rows) => {
      const names = namedCount(rows);
      const bestNames = namedCount(best);
      return names > bestNames ||
        (names > 0 && names === bestNames && rows.length > best.length)
        ? rows
        : best;
    }, []);
    if (bestNamed.length) return bestNamed;
    if (namedCount(fallback)) return fallback;
    return candidates.reduce((best, rows) =>
      rows.length > best.length ? rows : best,
    );
  });
  return events.sort((a, b) => eventMinute(a) - eventMinute(b));
}
