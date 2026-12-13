import { unstable_cache } from "next/cache";
import { getLiveScoreSettings } from "@/data/live-score-settings";
import {
  getLiveScoreTeamAliases,
  liveScoreTeamIds,
} from "@/data/live-score-team-aliases";
import { getLiveThaiFootballMatches } from "@/data/thai-football";
import { readHalaScore } from "@/lib/live-scores/halascore";
import { fixtureKey, isLiveCandidate } from "@/lib/live-scores/model";
import { liveTeamSides } from "@/lib/live-scores/team-identity";
import {
  competitionSlug,
  type ProviderFixture,
} from "@/lib/live-scores/providers";

const headers = { "Cache-Control": "private, no-store" };

const getCandidates = unstable_cache(
  async () => {
    const now = Date.now();
    const matches = await getLiveThaiFootballMatches(now);
    return matches
      .map((match) => ({
        homeTeamId: match.home.liveScoreTeamId,
        awayTeamId: match.away.liveScoreTeamId,
        fixture: {
          id: match.id,
          kickoffAt: match.kickoffAt,
          status: match.status,
          homeName: match.home.nameEn ?? "",
          awayName: match.away.nameEn ?? "",
          competition: match.competitionEn ?? match.competition,
          organizerTournamentId: match.organizerTournamentId,
        } satisfies ProviderFixture,
      }))
      .filter(
        ({ fixture }) =>
          competitionSlug(fixture) === "thai-league-cup" &&
          isLiveCandidate(fixture, now),
      );
  },
  ["halascore-live-score-candidates"],
  { revalidate: 20 },
);

const getAliases = unstable_cache(
  (ids: string[]) => getLiveScoreTeamAliases(ids, ["halascore"]),
  ["halascore-live-score-aliases"],
  { revalidate: 300, tags: ["live-score-team-aliases"] },
);

const getSnapshot = unstable_cache(
  async (fixtures: ProviderFixture[]) => {
    const signal = AbortSignal.timeout(5000);
    const reports = await Promise.all(
      fixtures.map(async (fixture) => {
        const score = await readHalaScore(fixture, signal);
        return score ? ([fixtureKey(fixture), score] as const) : null;
      }),
    );
    return Object.fromEntries(reports.filter((report) => report !== null));
  },
  ["halascore-live-score-snapshot-with-aliases"],
  { revalidate: 20, tags: ["live-score-team-aliases"] },
);

export async function GET() {
  const { enabled } = await getLiveScoreSettings();
  if (!enabled.includes("halascore")) {
    return new Response(null, { status: 204, headers });
  }
  const candidates = await getCandidates();
  if (!candidates.length) return Response.json({}, { headers });
  const ids = [
    ...new Set(
      liveScoreTeamIds(candidates, ({ homeTeamId, awayTeamId }) => [
        homeTeamId,
        awayTeamId,
      ]),
    ),
  ].sort();
  // Keep these lookups outside the snapshot cache so each can reuse its own entry.
  const aliases = await getAliases(ids);
  const fixtures = candidates.map(({ homeTeamId, awayTeamId, fixture }) => ({
    ...fixture,
    teamAliases: liveTeamSides(aliases, homeTeamId, awayTeamId),
  }));
  return Response.json(await getSnapshot(fixtures), { headers });
}
