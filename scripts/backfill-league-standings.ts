import {
  assertMaintenanceTarget,
  databaseTarget,
  type DatabaseTarget,
} from "./database-target.ts";
import { eq } from "drizzle-orm";
import { FANTASY_SEASON_SLUG } from "../src/lib/fantasy/season.ts";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function backfillLeagueStandings() {
  const [{ transactionDb }, { fantasySeasons }, standingsService] =
    await Promise.all([
      import("../src/db/transaction.ts"),
      import("../src/db/schema.ts"),
      import("../src/lib/fantasy/league-standings-service.ts"),
    ]);
  const { lockFantasySeason } =
    await import("../src/lib/fantasy/season-lock.ts");
  assertMaintenanceTarget(
    (await transactionDb.execute<DatabaseTarget>(databaseTarget)).rows[0],
  );
  const seasons = await transactionDb
    .select({ id: fantasySeasons.id, slug: fantasySeasons.slug })
    .from(fantasySeasons)
    .where(eq(fantasySeasons.slug, FANTASY_SEASON_SLUG));
  if (!seasons.length) throw new Error("Configured Fantasy season is missing.");

  for (const season of seasons) {
    const result = await transactionDb.transaction(async (tx) => {
      await lockFantasySeason(tx, season.id);
      return standingsService.refreshOverallLeagueStandings(season.id, tx);
    });
    console.log(
      `${season.slug}: ${result.standings} Overall standings through GW ${result.throughGameweekNumber ?? "not scored"}.`,
    );
  }
}

backfillLeagueStandings().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
