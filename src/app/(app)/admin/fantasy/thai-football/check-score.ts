"use server";

import { getLiveScoreSettings } from "@/data/live-score-settings";
import { getLiveScoreTeamAliases } from "@/data/live-score-team-aliases";
import { getThaiFootballMatch } from "@/data/thai-football";
import { requireAdmin } from "@/lib/auth/context";
import { inspectFixtureScores } from "@/lib/live-scores/inspection";
import { liveTeamSides } from "@/lib/live-scores/team-identity";
import { validMatchUuid } from "@/lib/thai-football-form";

export async function checkThaiFootballScore(id: string) {
  await requireAdmin();
  if (typeof id !== "string" || !validMatchUuid(id)) return null;

  const match = await getThaiFootballMatch(id);
  if (!match) return null;
  const { enabled } = await getLiveScoreSettings();
  const homeId = match.home.liveScoreTeamId;
  const awayId = match.away.liveScoreTeamId;
  const aliases = await getLiveScoreTeamAliases(
    [homeId, awayId].filter((id): id is string => id !== null),
    enabled,
  );

  return inspectFixtureScores(
    {
      id: match.id,
      kickoffAt: match.kickoffAt,
      status: match.status,
      homeThai: match.home.name,
      awayThai: match.away.name,
      homeName: match.home.nameEn || match.home.name || "",
      awayName: match.away.nameEn || match.away.name || "",
      competition: match.competitionEn || match.competition,
      organizerMatchId: match.organizerMatchId,
      organizerTournamentId: match.organizerTournamentId,
      teamAliases: liveTeamSides(aliases, homeId, awayId),
    },
    enabled,
  );
}
