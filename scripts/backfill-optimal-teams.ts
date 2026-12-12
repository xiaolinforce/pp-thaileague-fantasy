import {
  assertMaintenanceTarget,
  databaseTarget,
  type DatabaseTarget,
} from "./database-target.ts";
import { FANTASY_SEASON_SLUG } from "../src/lib/fantasy/season.ts";
import { loadEnvConfig } from "@next/env";
import { and, asc, eq, inArray, sql } from "drizzle-orm";

loadEnvConfig(process.cwd());

async function backfillOptimalTeams() {
  const [
    { transactionDb: db },
    {
      fantasyGameweeks,
      fantasyGameweekOptimalTeams,
      fantasyGameweekOptimalTeamPlayers,
      fantasySeasons,
    },
    optimalTeamService,
    { hasCurrentOptimalTeam },
    { lockFantasySeason },
  ] = await Promise.all([
    import("../src/db/transaction.ts"),
    import("../src/db/schema.ts"),
    import("../src/lib/fantasy/optimal-team-service.ts"),
    import("../src/lib/fantasy/optimal-team.ts"),
    import("../src/lib/fantasy/season-lock.ts"),
  ]);
  assertMaintenanceTarget(
    (await db.execute<DatabaseTarget>(databaseTarget)).rows[0],
  );
  const args = process.argv
    .slice(2)
    .filter((arg) => arg.startsWith("--gameweek"));
  if (
    args.length > 1 ||
    (args.length && !/^--gameweek=([1-9]|[12]\d|30)$/.test(args[0]))
  )
    throw new Error("Choose one --gameweek=1 through --gameweek=30.");
  const week = args.length ? Number(args[0].split("=")[1]) : undefined;
  // Read at most one season. The same predicate verifies what was persisted.
  const loadWeeks = (database: Pick<typeof db, "select">, id?: string) =>
    database
      .select({
        id: fantasyGameweeks.id,
        seasonId: fantasyGameweeks.fantasySeasonId,
        tierRulesVersion: fantasyGameweeks.tierRulesVersion,
        resultStatus: fantasyGameweekOptimalTeams.status,
        algorithmVersion: fantasyGameweekOptimalTeams.algorithmVersion,
        memberCount: sql<number>`(select count(*)::int from ${fantasyGameweekOptimalTeamPlayers} where ${fantasyGameweekOptimalTeamPlayers.optimalTeamId} = ${fantasyGameweekOptimalTeams.id})`,
        number: fantasyGameweeks.number,
        status: fantasyGameweeks.status,
      })
      .from(fantasyGameweeks)
      .innerJoin(
        fantasySeasons,
        eq(fantasyGameweeks.fantasySeasonId, fantasySeasons.id),
      )
      .leftJoin(
        fantasyGameweekOptimalTeams,
        eq(fantasyGameweekOptimalTeams.fantasyGameweekId, fantasyGameweeks.id),
      )
      .where(
        and(
          eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
          week ? eq(fantasyGameweeks.number, week) : undefined,
          inArray(fantasyGameweeks.status, ["provisional", "final"]),
          id ? eq(fantasyGameweeks.id, id) : undefined,
        ),
      )
      .orderBy(asc(fantasyGameweeks.number));

  const gameweeks = (await loadWeeks(db)).filter(
    (row) => !hasCurrentOptimalTeam(row),
  );
  if (gameweeks.length === 0) {
    console.log(
      "No eligible Gameweeks need an optimal-team backfill in this scope.",
    );
    return;
  }

  const unresolved: number[] = [];
  for (const gameweek of gameweeks) {
    console.log(
      `GW ${gameweek.number} (${gameweek.status}): computing persisted optimal team...`,
    );
    // A failed recomputation must not delete the last historical result.
    const rollback = new Error("Incomplete historical data");
    const result = await db
      .transaction(async (tx) => {
        await lockFantasySeason(tx, gameweek.seasonId);
        const [current] = await loadWeeks(tx, gameweek.id);
        if (!current) throw rollback;
        if (hasCurrentOptimalTeam(current))
          return { state: "unchanged" } as const;
        const computed =
          await optimalTeamService.recalculateGameweekOptimalTeam(
            gameweek.id,
            tx,
          );
        if (computed.state !== "ready") {
          console.warn(
            `GW ${gameweek.number} retained prior state (${computed.state}).`,
          );
          throw rollback;
        }
        const [verified] = await loadWeeks(tx, gameweek.id);
        if (!verified || !hasCurrentOptimalTeam(verified)) {
          console.warn(
            `GW ${gameweek.number} retained prior state (inconsistent result).`,
          );
          throw rollback;
        }
        return computed;
      })
      .catch((error: unknown) => {
        if (error !== rollback) throw error;
        return null;
      });
    if (!result) {
      unresolved.push(gameweek.number);
      continue;
    }
    if (result.state === "unchanged") continue;
    console.log(
      `GW ${gameweek.number} (${gameweek.status}): ready, ${result.totalPoints} points from ${result.players} players.`,
    );
  }
  if (unresolved.length)
    throw new Error(
      "Check the original deadline pool and eligibility for GW " +
        unresolved.join(", "),
    );
}

backfillOptimalTeams().catch((error) => {
  console.error(
    error instanceof Error && error.message.startsWith("Check the original")
      ? error.message
      : "Optimal team backfill failed. Check database target, gameweek and stored results.",
  );
  process.exitCode = 1;
});
