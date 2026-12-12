import "server-only";
import { resolvePlayerTier } from "@/lib/fantasy/rules";

import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";

import { db } from "@/db";
import {
  competitionEntries,
  fantasyGameweeks,
  fantasyPlayerRankings,
  fantasyPlayerOwnerships,
  fantasyPlayers,
  fantasyPlayerTiers,
  fantasyRankingRuns,
  fantasySeasons,
  players,
  playerRegistrations,
} from "@/db/schema";
import {
  classifyLikelyClubStartingGoalkeepers,
  type AutoFillPlayer,
} from "@/lib/fantasy/auto-fill";
import type { FantasyPosition } from "@/lib/fantasy/rules";
import { getCurrentPlayerClubs } from "@/lib/fantasy/player-club-service";

export async function getFantasyAutoFillCandidates(
  season: typeof fantasySeasons.$inferSelect,
  gameweek: typeof fantasyGameweeks.$inferSelect,
  database: Pick<typeof db, "select"> = db,
) {
  const publishedRuns = await database
    .select({
      id: fantasyRankingRuns.id,
    })
    .from(fantasyRankingRuns)
    .innerJoin(
      fantasyGameweeks,
      eq(fantasyRankingRuns.effectiveGameweekId, fantasyGameweeks.id),
    )
    .where(
      and(
        eq(fantasyRankingRuns.fantasySeasonId, season.id),
        eq(fantasyRankingRuns.status, "published"),
        lte(fantasyGameweeks.number, gameweek.number),
      ),
    )
    .orderBy(
      desc(fantasyGameweeks.number),
      desc(fantasyRankingRuns.publishedAt),
    )
    .limit(1);
  const publishedRun = publishedRuns[0];
  if (!publishedRun) return null;

  const rows = await database
    .select({
      fantasyPlayerId: fantasyPlayers.id,
      clubId: competitionEntries.clubId,
      position: fantasyPlayers.lockedPosition,
      overallRank: fantasyPlayerRankings.overallRank,
      projectedPoints: fantasyPlayerRankings.projectedPoints,
      ownershipPercent: fantasyPlayerOwnerships.selectedPercent,
      ownershipTeamCount: fantasyPlayerOwnerships.countedTeamCount,
      isThai: fantasyPlayers.isThai,
    })
    .from(fantasyPlayers)
    .leftJoin(
      fantasyPlayerRankings,
      and(
        eq(fantasyPlayerRankings.fantasyPlayerId, fantasyPlayers.id),
        eq(fantasyPlayerRankings.rankingRunId, publishedRun.id),
      ),
    )
    .innerJoin(players, eq(fantasyPlayers.playerId, players.id))
    .innerJoin(
      playerRegistrations,
      eq(fantasyPlayers.playerId, playerRegistrations.playerId),
    )
    .innerJoin(
      competitionEntries,
      eq(playerRegistrations.competitionEntryId, competitionEntries.id),
    )
    .leftJoin(
      fantasyPlayerOwnerships,
      and(
        eq(fantasyPlayerOwnerships.fantasyPlayerId, fantasyPlayers.id),
        eq(fantasyPlayerOwnerships.fantasyGameweekId, gameweek.id),
      ),
    )
    .where(
      and(
        eq(fantasyPlayers.fantasySeasonId, season.id),
        eq(fantasyPlayers.isAvailable, true),
        eq(players.isActive, true),
        eq(playerRegistrations.status, "active"),
        eq(competitionEntries.competitionSeasonId, season.competitionSeasonId),
      ),
    )
    .orderBy(asc(fantasyPlayers.id), asc(competitionEntries.id));
  const fantasyPlayerIds = [...new Set(rows.map((row) => row.fantasyPlayerId))];
  if (fantasyPlayerIds.length === 0) return [];
  const currentClubs = await getCurrentPlayerClubs({
    database,
    season,
    fantasyPlayerIds,
  });

  const tierRows = await database
    .select({
      fantasyPlayerId: fantasyPlayerTiers.fantasyPlayerId,
      level: fantasyPlayerTiers.level,
      gameweekNumber: fantasyGameweeks.number,
    })
    .from(fantasyPlayerTiers)
    .innerJoin(
      fantasyGameweeks,
      eq(fantasyPlayerTiers.effectiveGameweekId, fantasyGameweeks.id),
    )
    .where(
      and(
        inArray(fantasyPlayerTiers.fantasyPlayerId, fantasyPlayerIds),
        eq(fantasyGameweeks.fantasySeasonId, season.id),
        lte(fantasyGameweeks.number, gameweek.number),
      ),
    )
    .orderBy(asc(fantasyGameweeks.number));
  const tierByPlayer = new Map<string, number>();
  for (const row of tierRows) {
    tierByPlayer.set(row.fantasyPlayerId, row.level);
  }

  const candidatesById = new Map<string, AutoFillPlayer>();
  for (const row of rows) {
    if (currentClubs.get(row.fantasyPlayerId) !== row.clubId) continue;
    if (candidatesById.has(row.fantasyPlayerId)) continue;
    candidatesById.set(row.fantasyPlayerId, {
      id: row.fantasyPlayerId,
      clubId: row.clubId,
      position: row.position as FantasyPosition,
      tier: resolvePlayerTier(
        tierByPlayer.get(row.fantasyPlayerId),
        gameweek.tierRulesVersion,
      ),
      overallRank: row.overallRank,
      projectedPoints: row.projectedPoints,
      ownershipPercent: row.ownershipPercent ?? 0,
      ownershipTeamCount: row.ownershipTeamCount ?? 0,
      isThai: row.isThai,
      isLikelyClubStartingGoalkeeper: false,
    });
  }

  return classifyLikelyClubStartingGoalkeepers([...candidatesById.values()]);
}
