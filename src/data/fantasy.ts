import "server-only";
import { FANTASY_SEASON_SLUG } from "@/lib/fantasy/season";

import { and, asc, count, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { transactionDb } from "@/db/transaction";
import {
  clubs,
  clubVisualIdentities,
  fantasyGameweeks,
  fantasyGameweekPlayerPool,
  fantasyPlayerMatchPoints,
  fantasyPlayerMatchStats,
  fantasyPlayers,
  fantasySeasons,
  fantasyTeamGameweekScores,
  fantasyTransferRevisions,
  fantasyTeamSelectionPlayers,
  fantasyTeamSelections,
  fantasyTeams,
  fixtures,
  players,
} from "@/db/schema";
import {
  isTeamOpeningGameweek,
  resolvePlayerTier,
  type TierRulesVersion,
  THAI_LEAGUE_FANTASY_RULES,
  type FantasyChip,
} from "@/lib/fantasy/rules";
import { getTransferRevisionState } from "@/lib/fantasy/transfer-revisions";
import { resolveFantasyGameweekContext } from "@/lib/fantasy/gameweek-context";
import { hasGameweekDeadlinePassed } from "@/lib/fantasy/points-gameweek";
import { aggregateDisplayedPoints } from "@/lib/fantasy/points-presentation";
export type { PlayerPointsRow } from "@/lib/fantasy/points-presentation";
import { requireAdmin, requireFantasyProfile } from "@/lib/auth/context";
import { logServerTiming } from "@/lib/server/performance";
import { isFantasySelectionInput } from "@/lib/fantasy/selection-input";
import { normalizeFantasyRevisionMembers } from "@/lib/fantasy/revision-snapshot";
import { getCurrentPlayerClubs } from "@/lib/fantasy/player-club-service";
import { getTierRelief } from "@/lib/fantasy/tier-relief-service";
import type { FantasyTransaction } from "@/lib/fantasy/season-lock";

export type FantasySquadMember = {
  fantasyPlayerId: string;
  clubId: string;
  isAvailable?: boolean;
  position: "goalkeeper" | "defender" | "midfielder" | "forward";
  tier: number;
  isThai: boolean;
  lineupRole: "starter" | "bench";
  benchOrder: number | null;
  captainRole: "none" | "captain" | "vice_captain";
};

export type FantasySelectionDraftMember = Pick<
  FantasySquadMember,
  "fantasyPlayerId" | "lineupRole" | "benchOrder" | "captainRole"
>;

export type FantasyState = {
  seasonId: string;
  seasonFinished: boolean;
  team: {
    id: string;
    name: string;
    freeTransfers: number;
    openingGameweek: boolean;
  };
  gameweek: {
    id: string;
    number: number;
    deadlineAt: string;
    status: string;
    scoreComplete: boolean;
    tierRulesVersion?: TierRulesVersion;
  };
  selection: {
    id: string | null;
    revision: number;
    status: "draft" | "locked";
    activeChip: FantasyChip | null;
    baselineSquadIds: string[];
    baselineMembers: FantasySelectionDraftMember[] | null;
    baselineActiveChip: FantasyChip | null;
    hasPendingChanges: boolean;
    netTransferCount: number;
    transferPoints: number;
    members: FantasySquadMember[];
    tierRelief?: { eventId: string; allowedPlayerIds: string[] } | null;
  };
  chipsRemaining: Record<FantasyChip, number>;
};

export async function getFantasyState(): Promise<FantasyState> {
  const startedAt = Date.now();
  await connection();
  const profile = await requireFantasyProfile();
  // The editable lineup and the revision used for optimistic writes must
  // describe the same save, including across a simultaneous Gameweek lock.
  const state = await transactionDb.transaction(
    (tx) => loadTeamSnapshot(tx, profile),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  logServerTiming("fantasy.state", startedAt, {
    squadMembers: state.selection.members.length,
  });
  return state;
}

async function loadTeamSnapshot(
  tx: FantasyTransaction,
  profile: Awaited<ReturnType<typeof requireFantasyProfile>>,
) {
  const fantasySeason = profile.season;
  const weeks = await tx
    .select({
      gameweek: fantasyGameweeks,
      lockedChip: fantasyTeamSelections.activeChip,
      selectionStatus: fantasyTeamSelections.status,
      squadSize: count(fantasyTeamSelectionPlayers.id),
    })
    .from(fantasyGameweeks)
    .leftJoin(
      fantasyTeamSelections,
      and(
        eq(fantasyTeamSelections.fantasyGameweekId, fantasyGameweeks.id),
        eq(fantasyTeamSelections.fantasyTeamId, profile.team.id),
      ),
    )
    .leftJoin(
      fantasyTeamSelectionPlayers,
      eq(fantasyTeamSelectionPlayers.selectionId, fantasyTeamSelections.id),
    )
    .where(eq(fantasyGameweeks.fantasySeasonId, fantasySeason.id))
    .groupBy(fantasyGameweeks.id, fantasyTeamSelections.id);
  const context = resolveFantasyGameweekContext(
    weeks.map(({ gameweek }) => gameweek),
  );
  if (!context) throw new Error("Fantasy Gameweeks were not found.");
  const { gameweek, seasonFinished } = context;
  const [current] = await tx
    .select({ team: fantasyTeams, selection: fantasyTeamSelections })
    .from(fantasyTeams)
    .leftJoin(
      fantasyTeamSelections,
      and(
        eq(fantasyTeamSelections.fantasyTeamId, fantasyTeams.id),
        eq(fantasyTeamSelections.fantasyGameweekId, gameweek.id),
      ),
    )
    .where(
      and(
        eq(fantasyTeams.id, profile.team.id),
        eq(fantasyTeams.managerId, profile.manager.id),
        eq(fantasyTeams.fantasySeasonId, fantasySeason.id),
      ),
    );
  if (!current) throw new Error("Fantasy team was not found.");
  const selection = current.selection;
  const members = selection
    ? await tx
        .select()
        .from(fantasyTeamSelectionPlayers)
        .where(eq(fantasyTeamSelectionPlayers.selectionId, selection.id))
    : [];
  // Only the first confirmed revision is a reset baseline. A second one
  // detects pending changes; cancelled revisions still advance the version.
  const revisions = selection
    ? await tx
        .select({
          revision: fantasyTransferRevisions.revision,
          status: fantasyTransferRevisions.status,
          lineup: fantasyTransferRevisions.lineup,
          activeChip: fantasyTransferRevisions.activeChip,
          squad: fantasyTransferRevisions.squad,
        })
        .from(fantasyTransferRevisions)
        .where(
          and(
            eq(fantasyTransferRevisions.selectionId, selection.id),
            eq(fantasyTransferRevisions.status, "confirmed"),
          ),
        )
        .orderBy(asc(fantasyTransferRevisions.revision))
        .limit(2)
    : [];
  const [latest] = selection
    ? await tx
        .select({ revision: fantasyTransferRevisions.revision })
        .from(fantasyTransferRevisions)
        .where(eq(fantasyTransferRevisions.selectionId, selection.id))
        .orderBy(desc(fantasyTransferRevisions.revision))
        .limit(1)
    : [];
  const lockedWeeks = weeks.filter((week) => week.selectionStatus === "locked");
  const openingGameweek = isTeamOpeningGameweek(
    lockedWeeks
      .filter((week) => week.gameweek.number < gameweek.number)
      .map((week) => week.squadSize),
    THAI_LEAGUE_FANTASY_RULES,
  );
  const revisionState = getTransferRevisionState(revisions, openingGameweek);
  const baselineSquadIds =
    revisionState.baselineSquadIds.length > 0
      ? revisionState.baselineSquadIds
      : members.map((member) => member.fantasyPlayerId);
  const baselineRevision = revisionState.baselineRevision
    ? (revisions.find(
        (revision) => revision.revision === revisionState.baselineRevision,
      ) ?? null)
    : null;
  const baselineSnapshot = normalizeFantasyRevisionMembers(
    (baselineRevision?.lineup as { members?: unknown } | null)?.members,
  );
  const baselineInput = selection
    ? {
        selectionId: selection.id,
        expectedRevision: baselineRevision?.revision ?? 0,
        members: baselineSnapshot ?? [],
        activeChip: baselineRevision?.activeChip ?? null,
      }
    : null;
  const baselineMembers = openingGameweek
    ? []
    : baselineInput && isFantasySelectionInput(baselineInput)
      ? baselineInput.members.map((member) => ({
          fantasyPlayerId: member.fantasyPlayerId,
          lineupRole: member.lineupRole,
          benchOrder: member.benchOrder,
          captainRole: member.captainRole,
        }))
      : null;

  const chipUses: Record<FantasyChip, number> = {
    triple_captain: 0,
    bench_boost: 0,
    wildcard: 0,
  };
  for (const { lockedChip } of lockedWeeks)
    if (lockedChip) chipUses[lockedChip]++;

  const editable =
    !seasonFinished &&
    selection?.status === "draft" &&
    gameweek.status === "open";
  const displayClubs = editable
    ? await getCurrentPlayerClubs({
        database: tx,
        season: fantasySeason,
        fantasyPlayerIds: members.map((member) => member.fantasyPlayerId),
      })
    : new Map(
        (
          await tx
            .select({
              fantasyPlayerId: fantasyGameweekPlayerPool.fantasyPlayerId,
              clubIdSnapshot: fantasyGameweekPlayerPool.clubIdSnapshot,
            })
            .from(fantasyGameweekPlayerPool)
            .where(
              and(
                eq(fantasyGameweekPlayerPool.fantasyGameweekId, gameweek.id),
                inArray(
                  fantasyGameweekPlayerPool.fantasyPlayerId,
                  members.map((member) => member.fantasyPlayerId),
                ),
              ),
            )
        ).map((member) => [member.fantasyPlayerId, member.clubIdSnapshot]),
      );
  const tierRelief = editable ? await getTierRelief(tx, selection.id) : null;
  return {
    seasonId: fantasySeason.id,
    seasonFinished,
    team: {
      id: current.team.id,
      name: current.team.name,
      freeTransfers: current.team.freeTransfers,
      openingGameweek,
    },
    gameweek: {
      id: gameweek.id,
      number: gameweek.number,
      deadlineAt: gameweek.deadlineAt.toISOString(),
      status: gameweek.status,
      scoreComplete: gameweek.scoreComplete,
      tierRulesVersion: gameweek.tierRulesVersion,
    },
    selection: {
      tierRelief: tierRelief?.allowedPlayerIds.length
        ? {
            eventId: tierRelief.eventId,
            allowedPlayerIds: tierRelief.allowedPlayerIds,
          }
        : null,
      id: selection?.id ?? null,
      revision: latest?.revision ?? 0,
      status: selection?.status ?? "locked",
      activeChip: selection?.activeChip ?? null,
      baselineSquadIds,
      baselineMembers,
      baselineActiveChip: openingGameweek
        ? null
        : (baselineRevision?.activeChip ?? null),
      hasPendingChanges: revisionState.hasPendingChanges,
      netTransferCount: selection?.netTransferCount ?? 0,
      transferPoints: selection?.transferPoints ?? 0,
      members: members.map((member) => ({
        fantasyPlayerId: member.fantasyPlayerId,
        clubId:
          displayClubs.get(member.fantasyPlayerId) ?? member.clubIdSnapshot,
        isAvailable: editable ? displayClubs.has(member.fantasyPlayerId) : true,
        position: member.positionSnapshot as FantasySquadMember["position"],
        tier: resolvePlayerTier(member.tierSnapshot, gameweek.tierRulesVersion),
        isThai: member.isThaiSnapshot,
        lineupRole: member.lineupRole,
        benchOrder: member.benchOrder,
        captainRole: member.captainRole,
      })),
    },
    chipsRemaining: {
      triple_captain: fantasySeason.chipUsesPerSeason - chipUses.triple_captain,
      bench_boost: fantasySeason.chipUsesPerSeason - chipUses.bench_boost,
      wildcard: fantasySeason.chipUsesPerSeason - chipUses.wildcard,
    },
  } satisfies FantasyState;
}

export type FantasyPointsGameweek = {
  number: number;
};

export type FantasyPointsSquadMember = FantasySquadMember & {
  name: { th: string; en: string };
  shortName: { th: string; en: string };
  club: { th: string; en: string };
  clubShort: { th: string; en: string };
  color: string;
  accent: string;
};

export async function getFantasyPointsState(requestedGameweek?: number) {
  await connection();
  const {
    season,
    team,
    gameweeks: gameweekRows,
    seasonFinished,
  } = await requireFantasyProfile();

  const now = new Date();
  const deadlinePassedGameweeks = gameweekRows.filter((gameweek) =>
    hasGameweekDeadlinePassed(gameweek.deadlineAt, now),
  );
  const defaultGameweek = deadlinePassedGameweeks.at(-1);
  const selectedGameweek =
    (Number.isInteger(requestedGameweek) && requestedGameweek! > 0
      ? deadlinePassedGameweeks.find(
          (gameweek) => gameweek.number === requestedGameweek,
        )
      : undefined) ?? defaultGameweek;
  if (!selectedGameweek)
    throw new Error("No deadline-passed Fantasy Gameweek was found.");
  const [[own], [highest]] = await Promise.all([
    db
      .select({
        id: fantasyTeamSelections.id,
        activeChip: fantasyTeamSelections.activeChip,
        transferPoints: fantasyTeamSelections.transferPoints,
        score: fantasyTeamGameweekScores,
      })
      .from(fantasyTeamSelections)
      .leftJoin(
        fantasyTeamGameweekScores,
        eq(fantasyTeamGameweekScores.selectionId, fantasyTeamSelections.id),
      )
      .where(
        and(
          eq(fantasyTeamSelections.fantasyTeamId, team.id),
          eq(fantasyTeamSelections.fantasyGameweekId, selectedGameweek.id),
        ),
      )
      .limit(1),
    db
      .select({
        id: fantasyTeamSelections.id,
        activeChip: fantasyTeamSelections.activeChip,
        totalPoints: fantasyTeamGameweekScores.totalPoints,
        autoSubstitutions: fantasyTeamGameweekScores.autoSubstitutions,
        teamName: fantasyTeams.name,
      })
      .from(fantasyTeamGameweekScores)
      .innerJoin(
        fantasyTeamSelections,
        eq(fantasyTeamGameweekScores.selectionId, fantasyTeamSelections.id),
      )
      .innerJoin(
        fantasyTeams,
        eq(fantasyTeamSelections.fantasyTeamId, fantasyTeams.id),
      )
      .where(
        and(
          eq(fantasyTeamSelections.fantasyGameweekId, selectedGameweek.id),
          exists(
            db
              .select({ id: fantasyTeamSelectionPlayers.id })
              .from(fantasyTeamSelectionPlayers)
              .where(
                eq(
                  fantasyTeamSelectionPlayers.selectionId,
                  fantasyTeamSelections.id,
                ),
              ),
          ),
        ),
      )
      .orderBy(
        desc(fantasyTeamGameweekScores.totalPoints),
        asc(fantasyTeams.name),
      )
      .limit(1),
  ]);
  const teamScore = own?.score;
  const selectionIds = [
    ...new Set(
      [own?.id, highest?.id].filter((id): id is string => Boolean(id)),
    ),
  ];
  const displayClubId = sql<string>`coalesce(${fantasyGameweekPlayerPool.clubIdSnapshot}, ${fantasyTeamSelectionPlayers.clubIdSnapshot})`;
  const squadRows = selectionIds.length
    ? await db
        .select({
          member: fantasyTeamSelectionPlayers,
          displayClubId,
          fullNameTh: players.fullNameTh,
          fullNameEn: players.fullNameEn,
          shortNameTh: players.shortNameTh,
          shortNameEn: players.shortNameEn,
          clubNameTh: clubs.nameTh,
          clubNameEn: clubs.nameEn,
          clubShortNameTh: clubs.shortNameTh,
          clubShortNameEn: clubs.shortNameEn,
          clubAbbreviation: clubs.abbreviation,
          color: clubVisualIdentities.topLeftColor,
          accent: clubVisualIdentities.topRightColor,
        })
        .from(fantasyTeamSelectionPlayers)
        .innerJoin(
          fantasyPlayers,
          eq(fantasyTeamSelectionPlayers.fantasyPlayerId, fantasyPlayers.id),
        )
        .innerJoin(players, eq(fantasyPlayers.playerId, players.id))
        .leftJoin(
          fantasyGameweekPlayerPool,
          and(
            eq(
              fantasyGameweekPlayerPool.fantasyGameweekId,
              selectedGameweek.id,
            ),
            eq(
              fantasyGameweekPlayerPool.fantasyPlayerId,
              fantasyTeamSelectionPlayers.fantasyPlayerId,
            ),
          ),
        )
        .innerJoin(clubs, eq(displayClubId, clubs.id))
        .leftJoin(
          clubVisualIdentities,
          eq(displayClubId, clubVisualIdentities.clubId),
        )
        .where(inArray(fantasyTeamSelectionPlayers.selectionId, selectionIds))
    : [];
  const playerIds = [
    ...new Set(squadRows.map((row) => row.member.fantasyPlayerId)),
  ];
  const pointRows = playerIds.length
    ? await db
        .select({
          fantasyPlayerId: fantasyPlayerMatchStats.fantasyPlayerId,
          minutes: fantasyPlayerMatchStats.minutes,
          totalPoints: fantasyPlayerMatchPoints.totalPoints,
          breakdown: fantasyPlayerMatchPoints.breakdown,
        })
        .from(fantasyPlayerMatchStats)
        .innerJoin(
          fantasyPlayerMatchPoints,
          eq(
            fantasyPlayerMatchStats.id,
            fantasyPlayerMatchPoints.playerMatchStatsId,
          ),
        )
        .innerJoin(fixtures, eq(fantasyPlayerMatchStats.fixtureId, fixtures.id))
        .where(
          and(
            eq(fixtures.competitionSeasonId, season.competitionSeasonId),
            eq(fixtures.matchweek, selectedGameweek.number),
            inArray(fantasyPlayerMatchStats.fantasyPlayerId, playerIds),
          ),
        )
    : [];
  const squadFor = (selectionId?: string): FantasyPointsSquadMember[] =>
    squadRows
      .filter((row) => row.member.selectionId === selectionId)
      .map((row) => ({
        fantasyPlayerId: row.member.fantasyPlayerId,
        clubId: row.displayClubId,
        position: row.member.positionSnapshot as FantasySquadMember["position"],
        tier: resolvePlayerTier(
          row.member.tierSnapshot,
          selectedGameweek.tierRulesVersion,
        ),
        isThai: row.member.isThaiSnapshot,
        lineupRole: row.member.lineupRole,
        benchOrder: row.member.benchOrder,
        captainRole: row.member.captainRole,
        name: {
          th: row.fullNameTh ?? row.fullNameEn,
          en: row.fullNameEn,
        },
        shortName: {
          th:
            row.shortNameTh ??
            row.shortNameEn ??
            row.fullNameTh ??
            row.fullNameEn,
          en: row.shortNameEn ?? row.fullNameEn,
        },
        club: { th: row.clubNameTh, en: row.clubNameEn },
        clubShort: {
          th: row.clubShortNameTh ?? row.clubAbbreviation ?? row.clubNameTh,
          en: row.clubShortNameEn ?? row.clubAbbreviation ?? row.clubNameEn,
        },
        color: row.color ?? "#1b6a55",
        accent: row.accent ?? "#f4f1eb",
      }))
      .sort((a, b) => {
        if (a.lineupRole !== b.lineupRole)
          return a.lineupRole === "starter" ? -1 : 1;
        return (a.benchOrder ?? -1) - (b.benchOrder ?? -1);
      });
  const members = squadFor(own?.id);
  const fantasy = {
    seasonFinished,
    gameweek: {
      number: selectedGameweek.number,
      scoreComplete: selectedGameweek.scoreComplete,
    },
    selection: {
      activeChip: own?.activeChip ?? null,
      transferPoints: own?.transferPoints ?? 0,
    },
  };
  return {
    fantasy,
    gameweeks: deadlinePassedGameweeks.map((gameweek) => ({
      number: gameweek.number,
    })) satisfies FantasyPointsGameweek[],
    squad: members,
    players: aggregateDisplayedPoints(
      pointRows,
      playerIds,
      selectedGameweek.scoreComplete,
    ),
    gameweekSummary: {
      averagePoints: selectedGameweek.averagePoints,
      highestPoints: selectedGameweek.highestPoints,
    },
    teamScore: teamScore
      ? {
          status: teamScore.status,
          lineupPoints: teamScore.lineupPoints,
          benchPoints: teamScore.benchPoints,
          captainBonus: teamScore.captainBonus,
          transferPoints: teamScore.transferPoints,
          totalPoints: teamScore.totalPoints,
          autoSubstitutions: teamScore.autoSubstitutions,
          computedAt: teamScore.computedAt.toISOString(),
        }
      : null,
    highestScoringTeam: highest
      ? {
          name: highest.teamName,
          totalPoints: highest.totalPoints,
          activeChip: highest.activeChip,
          autoSubstitutions: highest.autoSubstitutions,
          squad: squadFor(highest.id),
        }
      : null,
  };
}

export async function getFantasyAdminGameweeks() {
  await connection();
  await requireAdmin();
  const season = await db.query.fantasySeasons.findFirst({
    where: eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
  });
  if (!season) return [];
  return db
    .select()
    .from(fantasyGameweeks)
    .where(eq(fantasyGameweeks.fantasySeasonId, season.id))
    .orderBy(asc(fantasyGameweeks.number));
}
