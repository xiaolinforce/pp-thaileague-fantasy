import type { LiveMatchEvent, LiveScore } from "./model";

const priority = [
  "fotmob",
  "flashscore",
  "sportscore",
  "halascore",
  "thscore",
] as const;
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

function preferredEvents(candidates: readonly LiveMatchEvent[][]) {
  // Choose one report to avoid duplicating events that differ across sources.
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
  return candidates.reduce(
    (best, rows) => (rows.length > best.length ? rows : best),
    [],
  );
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
  const pick = (kind: LiveMatchEvent["kind"], team?: LiveMatchEvent["team"]) =>
    preferredEvents(
      priority.map((provider) => {
        const rows =
          reports[provider]?.filter(
            (event) => event.kind === kind && (!team || event.team === team),
          ) ?? [];
        return team && rows.length > score[team] ? [] : rows;
      }),
    );
  const events = [
    ...pick("goal", "home"),
    ...pick("goal", "away"),
    ...pick("yellow-card"),
    ...pick("red-card"),
  ];
  return events.sort((a, b) => eventMinute(a) - eventMinute(b));
}
