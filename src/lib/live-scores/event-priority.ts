import type { LiveMatchEvent, LiveScore } from "./model";

const priority = ["sportscore", "flashscore", "thscore"] as const;
const kinds: readonly LiveMatchEvent["kind"][] = [
  "goal",
  "yellow-card",
  "red-card",
];
type SupplementalProvider = Exclude<(typeof priority)[number], "sportscore">;
type EventScore = Pick<LiveScore, "home" | "away" | "events" | "eventsSource">;
type SupplementalReports = Partial<
  Record<SupplementalProvider, readonly LiveMatchEvent[] | null>
>;

function eventMinute(event: LiveMatchEvent) {
  if (!event.minute) return Infinity;
  const [minute, stoppage = "0"] = event.minute.split("+");
  return Number(minute) * 100 + Number(stoppage);
}

export function selectLiveMatchEvents(
  score: EventScore,
  supplemental: SupplementalReports,
) {
  const reports = {
    sportscore: score.eventsSource === "sportscore" ? score.events : undefined,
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
    // Use one timeline per incident kind to avoid duplicating events whose
    // minutes or player names differ across sources.
    return (
      candidates.find((rows) => rows.some((event) => event.player.trim())) ??
      candidates.find((rows) => rows.length) ??
      []
    );
  });
  return events.sort((a, b) => eventMinute(a) - eventMinute(b));
}
