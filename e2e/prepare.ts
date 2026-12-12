import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { getQaDatabase } from "./database.ts";

async function prepare() {
  const { branchId, databaseUrl } = await getQaDatabase();

  process.env.DATABASE_URL = databaseUrl;
  const { transactionDb } = await import("../src/db/transaction.ts");
  await migrate(transactionDb, { migrationsFolder: "./drizzle" });

  const { FANTASY_SEASON_SLUG } = await import("../src/lib/fantasy/season.ts");
  const { runFantasyScenarioCli } =
    await import("../scripts/scenarios/fantasy-scenarios.ts");
  await runFantasyScenarioCli([
    "gw1-before",
    `--branch-id=${branchId}`,
    `--season=${FANTASY_SEASON_SLUG}`,
  ]);
}

prepare().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "E2E fixture setup failed.",
  );
  process.exitCode = 1;
});
