import {
  assertMaintenanceTarget,
  databaseTarget,
  type DatabaseTarget,
} from "./database-target.ts";
import { FANTASY_SEASON_SLUG } from "../src/lib/fantasy/season.ts";
import { loadEnvConfig } from "@next/env";
import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";

loadEnvConfig(process.cwd());

async function backfillOptimalTeams() {
  const [
    { db },
    { fantasyGameweeks, fantasyGameweekOptimalTeams, fantasySeasons },
    optimalTeamService,
    { OPTIMAL_TEAM_ALGORITHM_VERSION },
  ] = await Promise.all([
    import("../src/db/index.ts"),
    import("../src/db/schema.ts"),
    import("../src/lib/fantasy/optimal-team-service.ts"),
    import("../src/lib/fantasy/optimal-team.ts"),
  ]);
  assertMaintenanceTarget(
    (await db.execute<DatabaseTarget>(databaseTarget)).rows[0],
  );
  const { transactionDb } = await import("../src/db/transaction.ts");
  const args = process.argv
    .slice(2)
    .filter((arg) => arg.startsWith("--gameweek"));
  if (
    args.length > 1 ||
    (args.length && !/^--gameweek=([1-9]|[12]\d|30)$/.test(args[0]))
  )
    throw new Error("Choose one --gameweek=1 through --gameweek=30.");
  const week = args.length ? Number(args[0].split("=")[1]) : undefined;
  const gameweeks = await db
    .select({
      id: fantasyGameweeks.id,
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
        or(
          isNull(fantasyGameweekOptimalTeams.id),
          sql`${fantasyGameweekOptimalTeams.status}::text <> ${fantasyGameweeks.status}::text`,
          ne(
            fantasyGameweekOptimalTeams.algorithmVersion,
            OPTIMAL_TEAM_ALGORITHM_VERSION,
          ),
        ),
      ),
    )
    .orderBy(asc(fantasyGameweeks.number));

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
    const result = await transactionDb
      .transaction(async (tx) => {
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
        const [verified] = await tx
          .select({
            status: fantasyGameweekOptimalTeams.status,
            weekStatus: fantasyGameweeks.status,
          })
          .from(fantasyGameweekOptimalTeams)
          .innerJoin(
            fantasyGameweeks,
            eq(
              fantasyGameweeks.id,
              fantasyGameweekOptimalTeams.fantasyGameweekId,
            ),
          )
          .where(eq(fantasyGameweeks.id, gameweek.id));
        if (
          verified?.status !== verified?.weekStatus ||
          computed.players !== 15 ||
          !verified
        ) {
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
  console.error(error);
  process.exitCode = 1;
});
