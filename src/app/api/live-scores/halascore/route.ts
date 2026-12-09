import { unstable_cache } from "next/cache";
import { getLiveScoreSettings } from "@/data/live-score-settings";
import { getLiveThaiFootballMatches } from "@/data/thai-football";
import { readHalaScore } from "@/lib/live-scores/halascore";
import { fixtureKey, isLiveCandidate } from "@/lib/live-scores/model";
import {
  competitionSlug,
  type ProviderFixture,
} from "@/lib/live-scores/providers";

const headers = { "Cache-Control": "private, no-store" };

const getSnapshot = unstable_cache(
  async () => {
    const now = Date.now();
    const matches = await getLiveThaiFootballMatches(now);
    const fixtures = matches
      .map((match): ProviderFixture => ({
        id: match.id,
        kickoffAt: match.kickoffAt,
        status: match.status,
        homeName: match.home.nameEn ?? "",
        awayName: match.away.nameEn ?? "",
        competition: match.competitionEn ?? match.competition,
        organizerTournamentId: match.organizerTournamentId,
      }))
      .filter(
        (fixture) =>
          competitionSlug(fixture) === "thai-league-cup" &&
          isLiveCandidate(fixture, now),
      );
    const signal = AbortSignal.timeout(5000);
    const reports = await Promise.all(
      fixtures.map(async (fixture) => {
        const score = await readHalaScore(fixture, signal);
        return score ? ([fixtureKey(fixture), score] as const) : null;
      }),
    );
    return Object.fromEntries(reports.filter((report) => report !== null));
  },
  ["halascore-live-score-snapshot"],
  { revalidate: 20 },
);

export async function GET() {
  const { enabled } = await getLiveScoreSettings();
  if (!enabled.includes("halascore")) {
    return new Response(null, { status: 204, headers });
  }
  return Response.json(await getSnapshot(), { headers });
}
