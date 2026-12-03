import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { getQaDatabase } from "./database.ts";

async function prepare() {
  const { branchId, databaseUrl } = await getQaDatabase();

  process.env.DATABASE_URL = databaseUrl;
  const { transactionDb } = await import("../src/db/transaction.ts");
  await migrate(transactionDb, { migrationsFolder: "./drizzle" });

  const { FANTASY_SEASON_SLUG } =
    await import("../src/lib/fantasy/provisioning.ts");
  const { runFantasyScenarioCli } =
    await import("../scripts/scenarios/fantasy-scenarios.ts");
  await runFantasyScenarioCli([
    "gw1-before",
    `--branch-id=${branchId}`,
    `--season=${FANTASY_SEASON_SLUG}`,
  ]);

  // The copied historical GW1 may still use the retired four-tier rule set.
  await transactionDb.execute(sql`
    update fantasy_gameweeks as gameweek
    set tier_rules_version = default
    from fantasy_seasons as season
    where gameweek.fantasy_season_id = season.id
      and season.slug = ${FANTASY_SEASON_SLUG}
      and gameweek.number = 1
      and gameweek.status = 'open'
  `);
}

prepare().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "E2E fixture setup failed.",
  );
  process.exitCode = 1;
});
