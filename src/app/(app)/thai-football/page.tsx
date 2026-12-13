import {
  getThaiFootballMatches,
  getThaiFootballYears,
} from "@/data/thai-football";
import { pageMetadata } from "@/lib/seo-server";
import {
  currentBangkokMonth,
  isThaiFootballMonth,
} from "@/lib/thai-football-month";
import ThaiFootballCalendar from "./client";
import { getLiveScoreSettings } from "@/data/live-score-settings";
import {
  getLiveScoreTeamAliases,
  liveScoreTeamIds,
} from "@/data/live-score-team-aliases";

export const generateMetadata = () => pageMetadata("/thai-football");

export default async function ThaiFootballPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { month: requestedMonth } = await searchParams;
  const currentMonth = currentBangkokMonth();
  const month = isThaiFootballMonth(requestedMonth)
    ? requestedMonth
    : currentMonth;
  const [matches, matchYears, settings] = await Promise.all([
    getThaiFootballMatches(month),
    getThaiFootballYears(),
    getLiveScoreSettings(),
  ]);
  const aliases = await getLiveScoreTeamAliases(
    liveScoreTeamIds(
      matches.filter(
        ({ status }) => status === "scheduled" || status === "live",
      ),
      ({ home, away }) => [home.liveScoreTeamId, away.liveScoreTeamId],
    ),
    settings.enabled,
  );
  const currentYear = Number(currentMonth.slice(0, 4));
  const years = [
    ...new Set([
      ...matchYears,
      Number(month.slice(0, 4)),
      currentYear,
      currentYear + 1,
    ]),
  ].sort((a, b) => b - a);

  return (
    <ThaiFootballCalendar
      month={month}
      matches={matches}
      years={years}
      enabled={settings.enabled}
      aliases={aliases}
    />
  );
}
