import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidateTag } from "next/cache";

import { db } from "@/db";
import { transactionDb } from "@/db/transaction";
import {
  authUsers,
  fantasyGameweeks,
  fantasyLeagueMembers,
  fantasyLeagues,
  fantasyManagers,
  fantasySeasons,
  fantasyTeamSelectionPlayers,
  fantasyTeamSelections,
  fantasyTeams,
  fantasyTransferRevisions,
} from "@/db/schema";
import { createGuestTeamName } from "@/lib/auth/names";
import { resolveFantasyGameweekContext } from "@/lib/fantasy/gameweek-context";
import { refreshFantasyPlayerOwnership } from "@/lib/fantasy/ownership-service";
import {
  lockFantasySeason,
  type FantasyTransaction,
} from "@/lib/fantasy/season-lock";
import { THAI_LEAGUE_FANTASY_RULES } from "@/lib/fantasy/rules";
import { logServerTiming } from "@/lib/server/performance";

export const FANTASY_SEASON_SLUG = "thai-league-1-2026-27";

type SelectionMemberValue = typeof fantasyTeamSelectionPlayers.$inferInsert;

async function getSelectionMembers(
  tx: FantasyTransaction,
  selectionId: string,
): Promise<SelectionMemberValue[]> {
  return tx
    .select({
      selectionId: fantasyTeamSelectionPlayers.selectionId,
      fantasySeasonId: fantasyTeamSelectionPlayers.fantasySeasonId,
      fantasyPlayerId: fantasyTeamSelectionPlayers.fantasyPlayerId,
      clubIdSnapshot: fantasyTeamSelectionPlayers.clubIdSnapshot,
      positionSnapshot: fantasyTeamSelectionPlayers.positionSnapshot,
      tierSnapshot: fantasyTeamSelectionPlayers.tierSnapshot,
      isThaiSnapshot: fantasyTeamSelectionPlayers.isThaiSnapshot,
      lineupRole: fantasyTeamSelectionPlayers.lineupRole,
      benchOrder: fantasyTeamSelectionPlayers.benchOrder,
      captainRole: fantasyTeamSelectionPlayers.captainRole,
    })
    .from(fantasyTeamSelectionPlayers)
    .where(eq(fantasyTeamSelectionPlayers.selectionId, selectionId))
    .orderBy(asc(fantasyTeamSelectionPlayers.fantasyPlayerId));
}

async function ensureInitialRevision(
  tx: FantasyTransaction,
  selectionId: string,
  members: SelectionMemberValue[],
) {
  if (members.length !== THAI_LEAGUE_FANTASY_RULES.squadSize) {
    throw new Error(
      `Initial selection has ${members.length} players instead of ${THAI_LEAGUE_FANTASY_RULES.squadSize}.`,
    );
  }
  await tx
    .insert(fantasyTransferRevisions)
    .values({
      selectionId,
      revision: 1,
      status: "confirmed",
      squad: members.map((member) => member.fantasyPlayerId),
      lineup: { members },
      activeChip: null,
      netTransferCount: 0,
      transferPoints: 0,
    })
    .onConflictDoNothing();
}

type ProfileReader =
  Pick<typeof db, "select"> | Pick<FantasyTransaction, "select">;

async function loadGameweeks(
  database: ProfileReader,
  season: typeof fantasySeasons.$inferSelect,
) {
  const gameweeks = await database
    .select()
    .from(fantasyGameweeks)
    .where(eq(fantasyGameweeks.fantasySeasonId, season.id))
    .orderBy(asc(fantasyGameweeks.number));
  const context = resolveFantasyGameweekContext(gameweeks);
  if (!context) throw new Error("Fantasy Gameweeks were not found.");
  return { season, gameweeks, ...context };
}

async function getExistingSelection(
  database: ProfileReader,
  team: typeof fantasyTeams.$inferSelect,
  gameweek: typeof fantasyGameweeks.$inferSelect,
) {
  const [selection] = await database
    .select()
    .from(fantasyTeamSelections)
    .where(
      and(
        eq(fantasyTeamSelections.fantasyTeamId, team.id),
        eq(fantasyTeamSelections.fantasyGameweekId, gameweek.id),
      ),
    )
    .limit(1);
  return selection ?? null;
}

async function ensureInitialSelection(
  tx: FantasyTransaction,
  team: typeof fantasyTeams.$inferSelect,
  gameweek: typeof fantasyGameweeks.$inferSelect,
) {
  const selectionRows = await tx
    .insert(fantasyTeamSelections)
    .values({
      fantasyTeamId: team.id,
      fantasySeasonId: team.fantasySeasonId,
      fantasyGameweekId: gameweek.id,
      status: "draft",
      freeTransfersBefore: team.freeTransfers,
    })
    .onConflictDoNothing()
    .returning();
  const selection =
    selectionRows[0] ?? (await getExistingSelection(tx, team, gameweek));
  if (!selection) throw new Error("Initial selection could not be created.");
  const existingMembers = await getSelectionMembers(tx, selection.id);
  if (existingMembers.length === THAI_LEAGUE_FANTASY_RULES.squadSize) {
    await ensureInitialRevision(tx, selection.id, existingMembers);
    return selection;
  }
  if (existingMembers.length > 0) {
    throw new Error(
      `Initial selection is incomplete with ${existingMembers.length} players.`,
    );
  }
  return selection;
}

async function ensureSeasonTeam(
  tx: FantasyTransaction,
  input: {
    season: typeof fantasySeasons.$inferSelect;
    manager: typeof fantasyManagers.$inferSelect;
  },
) {
  const existingTeam = await tx.query.fantasyTeams.findFirst({
    where: and(
      eq(fantasyTeams.fantasySeasonId, input.season.id),
      eq(fantasyTeams.managerId, input.manager.id),
    ),
  });
  if (existingTeam) return existingTeam;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const teamRows = await tx
      .insert(fantasyTeams)
      .values({
        fantasySeasonId: input.season.id,
        managerId: input.manager.id,
        name: createGuestTeamName(),
        freeTransfers: input.season.weeklyFreeTransfers,
      })
      .onConflictDoNothing()
      .returning();
    if (teamRows[0]) return teamRows[0];

    const concurrentTeam = await tx.query.fantasyTeams.findFirst({
      where: and(
        eq(fantasyTeams.fantasySeasonId, input.season.id),
        eq(fantasyTeams.managerId, input.manager.id),
      ),
    });
    if (concurrentTeam) return concurrentTeam;
  }

  throw new Error("A unique Fantasy team name could not be generated.");
}

export async function ensureFantasyProfile(input: {
  authUserId: string;
  isAnonymous: boolean;
  existing?: {
    manager: typeof fantasyManagers.$inferSelect | null;
    team: typeof fantasyTeams.$inferSelect | null;
    season: typeof fantasySeasons.$inferSelect | null;
  };
}) {
  const startedAt = Date.now();
  const season =
    input.existing?.season?.slug === FANTASY_SEASON_SLUG
      ? input.existing.season
      : await db.query.fantasySeasons.findFirst({
          where: eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
        });
  if (!season) throw new Error("Fantasy season was not found.");

  const existingManager = input.existing?.manager;
  const existingTeam = input.existing?.team;
  if (
    existingManager?.authUserId === input.authUserId &&
    existingManager.status === (input.isAnonymous ? "guest" : "member") &&
    existingTeam?.managerId === existingManager.id &&
    existingTeam.fantasySeasonId === season.id
  ) {
    const context = await loadGameweeks(db, season);
    const selection = await getExistingSelection(
      db,
      existingTeam,
      context.gameweek,
    );
    if (!context.canProvisionSelection || selection?.status === "draft") {
      logServerTiming("fantasy.profile", startedAt, {
        fastPath: true,
        created: false,
      });
      return {
        ...context,
        manager: existingManager,
        team: existingTeam,
        selection,
        created: false,
      };
    }
  }

  const profile = await transactionDb.transaction(async (tx) => {
    // A Gameweek may have locked since the read-only path. Choose the draft
    // again under the same season lock used by saves and carryover.
    const lockedSeason = await lockFantasySeason(tx, season.id, "share");
    const context = await loadGameweeks(tx, lockedSeason);
    await lockProfileUsers(tx, [input.authUserId]);
    let manager = await tx.query.fantasyManagers.findFirst({
      where: eq(fantasyManagers.authUserId, input.authUserId),
    });
    const created = !manager;
    if (!manager) {
      [manager] = await tx
        .insert(fantasyManagers)
        .values({
          authUserId: input.authUserId,
          status: input.isAnonymous ? "guest" : "member",
        })
        .returning();
    } else if (!input.isAnonymous && manager.status === "guest") {
      [manager] = await tx
        .update(fantasyManagers)
        .set({ status: "member", updatedAt: new Date() })
        .where(eq(fantasyManagers.id, manager.id))
        .returning();
    }
    if (!manager) throw new Error("Fantasy manager could not be created.");

    const team = await ensureSeasonTeam(tx, { season: lockedSeason, manager });
    const [overall] = await tx
      .select({ id: fantasyLeagues.id })
      .from(fantasyLeagues)
      .where(
        and(
          eq(fantasyLeagues.fantasySeasonId, lockedSeason.id),
          eq(fantasyLeagues.type, "overall"),
        ),
      )
      .limit(1);
    if (!overall) throw new Error("Overall league was not found.");
    await tx
      .insert(fantasyLeagueMembers)
      .values({ fantasyLeagueId: overall.id, fantasyTeamId: team.id })
      .onConflictDoNothing();

    let selection = await getExistingSelection(tx, team, context.gameweek);
    if (!selection && context.canProvisionSelection) {
      selection = await ensureInitialSelection(tx, team, context.gameweek);
    }
    return { ...context, manager, team, selection, created };
  });
  logServerTiming("fantasy.profile", startedAt, {
    fastPath: false,
    created: profile.created,
  });
  return profile;
}

// Lock the auth rows even when a manager does not exist yet. A concurrent
// first page load and Guest upgrade must agree which profile owns the team.
async function lockProfileUsers(tx: FantasyTransaction, userIds: string[]) {
  const users = await tx
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(inArray(authUsers.id, userIds))
    .orderBy(asc(authUsers.id))
    .for("no key update");
  if (users.length !== new Set(userIds).size) {
    throw new Error("Fantasy profile account was not found.");
  }
}

export async function linkAnonymousFantasyProfile(input: {
  anonymousUserId: string;
  memberUserId: string;
}) {
  const ownershipChanged = await transactionDb.transaction(async (tx) => {
    const season = await tx.query.fantasySeasons.findFirst({
      where: eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
    });
    if (season) await lockFantasySeason(tx, season.id, "share");
    const users = [input.anonymousUserId, input.memberUserId];
    await lockProfileUsers(tx, users);
    const managers = await tx
      .select()
      .from(fantasyManagers)
      .where(inArray(fantasyManagers.authUserId, users))
      .orderBy(asc(fantasyManagers.id))
      .for("update");
    const guest = managers.find(
      (manager) => manager.authUserId === input.anonymousUserId,
    );
    if (!guest || guest.status !== "guest") return false;
    const abandon = managers.some(
      (manager) =>
        manager.id !== guest.id && manager.authUserId === input.memberUserId,
    );
    await tx
      .update(fantasyManagers)
      .set({
        authUserId: abandon ? null : input.memberUserId,
        status: abandon ? "abandoned" : "member",
        updatedAt: new Date(),
      })
      .where(eq(fantasyManagers.id, guest.id));
    if (!abandon || !season) return false;

    const [active] = await tx
      .select({ id: fantasyGameweeks.id })
      .from(fantasyGameweeks)
      .innerJoin(
        fantasyTeamSelections,
        eq(fantasyTeamSelections.fantasyGameweekId, fantasyGameweeks.id),
      )
      .innerJoin(
        fantasyTeams,
        eq(fantasyTeamSelections.fantasyTeamId, fantasyTeams.id),
      )
      .where(
        and(
          eq(fantasyTeams.managerId, guest.id),
          eq(fantasyTeams.isActive, true),
          eq(fantasyGameweeks.fantasySeasonId, season.id),
          eq(fantasyGameweeks.status, "open"),
        ),
      )
      .limit(1);
    if (!active) return false;
    await refreshFantasyPlayerOwnership(active.id, tx);
    return true;
  });
  if (ownershipChanged) revalidateTag("fantasy-ownership", "max");
}
