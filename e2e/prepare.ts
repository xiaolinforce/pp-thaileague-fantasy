import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/neon-serverless/migrator";

const sharedBranches = new Set([
  "br-late-block-a1ewumjr", // PP Dev development root
  "br-floral-silence-azzesg4n", // PP Prod production root
]);

async function prepare() {
  const branchId = process.env.E2E_NEON_BRANCH_ID?.trim();
  const databaseUrl = process.env.E2E_DATABASE_URL;
  if (!databaseUrl || !branchId || !/^br-[a-z0-9-]+$/.test(branchId)) {
    throw new Error(
      "Set E2E_DATABASE_URL and E2E_NEON_BRANCH_ID for a disposable PP Dev Neon branch.",
    );
  }
  if (sharedBranches.has(branchId)) {
    throw new Error(
      "E2E requires a disposable Neon branch. Shared branches are refused.",
    );
  }

  process.env.DATABASE_URL = databaseUrl;
  const { transactionDb } = await import("../src/db/transaction.ts");
  const target = await transactionDb.execute<{
    branch: string | null;
    database: string;
  }>(sql`
    select current_setting('neon.branch_id', true) as branch,
           current_database() as database
  `);
  if (
    target.rows[0]?.branch !== branchId ||
    target.rows[0]?.database !== "neondb"
  ) {
    throw new Error(
      "The connected database does not match the requested E2E branch and database.",
    );
  }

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
