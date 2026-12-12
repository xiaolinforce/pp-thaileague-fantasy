import { readFile, appendFile, writeFile } from "node:fs/promises";
import nextEnv from "@next/env";
import { Pool } from "@neondatabase/serverless";
import {
  assertMaintenanceTarget,
  targetQuery,
  type DatabaseTarget,
} from "../database-target.ts";
import {
  applyMigrationBatch,
  assertApplicationFirstReady,
  assertCandidateStage,
  checkMigration0043Data,
  migrationFromSource,
  needsCandidatePreflight,
  planMigrations,
  recordCandidateStage,
  ReleaseError,
} from "./core.ts";
import type { AppliedMigration, MigrationPolicy } from "./core.ts";

nextEnv.loadEnvConfig(process.cwd());

async function run() {
  const mode = process.argv[2];
  if (!["check", "apply-before", "apply-after", "verify"].includes(mode))
    throw new ReleaseError(
      "Expected check, apply-before, apply-after or verify.",
    );
  const expected = process.env.NEON_PRODUCTION_BRANCH_ID;
  if (!expected || !process.env.DATABASE_URL)
    throw new ReleaseError(
      "Database connection and explicit expected branch are required.",
    );
  if (
    mode.startsWith("apply-") &&
    (process.env.GITHUB_REF !== "refs/heads/main" ||
      process.env.GITHUB_ACTIONS !== "true" ||
      process.env.RELEASE_DRY_RUN === "true")
  ) {
    throw new ReleaseError(
      "Automatic apply is restricted to the main GitHub Actions release job.",
    );
  }
  const journal = JSON.parse(
    await readFile("drizzle/meta/_journal.json", "utf8"),
  );
  const migrations = await Promise.all(
    journal.entries.map(async (entry: { tag: string; when: number }) => {
      if (!/^\d{4}_[a-z0-9_]+$/.test(entry.tag))
        throw new ReleaseError("Invalid migration filename in journal.");
      return migrationFromSource(
        entry.tag,
        entry.when,
        await readFile(`drizzle/${entry.tag}.sql`, "utf8"),
      );
    }),
  );
  const policy: MigrationPolicy = JSON.parse(
    await readFile("scripts/release/migration-policy.json", "utf8"),
  );
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 15_000,
  });
  try {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("set local lock_timeout = '10s'");
      await client.query("set local statement_timeout = '60s'");
      const { rows } = await client.query<
        DatabaseTarget & { restore_at: Date }
      >(
        `select target.*, clock_timestamp() as restore_at from (${targetQuery}) target`,
      );
      try {
        assertMaintenanceTarget(rows[0], expected, expected);
      } catch {
        throw new ReleaseError(
          "Neon project, branch or database does not match the configured production target.",
        );
      }
      await client.query(
        "select pg_advisory_xact_lock(hashtext('pp-thaileague-fantasy:release'))",
      );
      await client.query(
        "lock table drizzle.__drizzle_migrations in exclusive mode",
      );
      const applied = await client.query<AppliedMigration>(
        "select hash, created_at from drizzle.__drizzle_migrations order by created_at",
      );
      const plan = planMigrations(migrations, applied.rows, policy);
      const preflight = needsCandidatePreflight(plan);
      if (preflight && (mode === "check" || mode === "apply-before")) {
        await checkMigration0043Data((statement) => client.query(statement));
        console.log("Migration 0043 data checks passed.");
      }
      console.log(
        `Confirmed branch ${expected}; ${applied.rows.length} applied, ${plan.pending.length} pending migrations; order=${plan.order}.`,
      );
      if (mode === "check" && process.env.GITHUB_ENV)
        await appendFile(
          process.env.GITHUB_ENV,
          `RELEASE_MIGRATION_ORDER=${plan.order}\nRELEASE_CANDIDATE_PREFLIGHT=${preflight}\n`,
        );
      if (mode === "verify" && plan.pending.length)
        throw new ReleaseError("Database still has pending migrations.");
      const expectedOrder =
        mode === "apply-after"
          ? "application-first"
          : mode === "apply-before"
            ? "database-first"
            : undefined;
      if (
        expectedOrder &&
        plan.pending.length &&
        plan.order !== expectedOrder
      ) {
        throw new ReleaseError(
          `Migration order is ${plan.order}; ${mode} is not permitted.`,
        );
      }
      if (mode === "apply-before" && preflight) {
        const statePath = process.env.RELEASE_STATE_PATH;
        if (!statePath)
          throw new ReleaseError(
            "Migration 0043 requires candidate preflight state.",
          );
        assertCandidateStage(
          JSON.parse(await readFile(statePath, "utf8")),
          process.env.GITHUB_SHA,
          "preflight",
        );
      }
      if (mode === "apply-after" && plan.pending.length) {
        const statePath = process.env.RELEASE_STATE_PATH;
        if (!statePath)
          throw new ReleaseError(
            "Application-first migration requires verified production state.",
          );
        assertApplicationFirstReady(
          JSON.parse(await readFile(statePath, "utf8")),
          process.env.GITHUB_SHA,
        );
      }
      if (mode.startsWith("apply-") && plan.pending.length) {
        const reference = `Pre-migration recovery reference: ${new Date(rows[0].restore_at).toISOString()} (subject to Neon history retention; not a backup).`;
        console.log(reference);
        if (process.env.GITHUB_STEP_SUMMARY)
          await appendFile(process.env.GITHUB_STEP_SUMMARY, `${reference}\n\n`);
        await applyMigrationBatch(
          (statement, parameters) => client.query(statement, parameters),
          plan.pending,
        );
        const after = await client.query<AppliedMigration>(
          "select hash, created_at from drizzle.__drizzle_migrations order by created_at",
        );
        if (planMigrations(migrations, after.rows, policy).pending.length)
          throw new ReleaseError("Migration journal verification failed.");
      }
      await client.query("commit");
      // The release plan was captured before SQL. Verification above requires
      // the entire committed journal, including 0043, to match this checkout.
      if (
        mode === "verify" &&
        process.env.RELEASE_CANDIDATE_PREFLIGHT === "true"
      ) {
        const statePath = process.env.RELEASE_STATE_PATH;
        if (!statePath)
          throw new ReleaseError(
            "Missing release state for journal verification.",
          );
        const state = JSON.parse(await readFile(statePath, "utf8"));
        const verified = recordCandidateStage(
          state,
          process.env.GITHUB_SHA,
          "journal-verified",
        );
        await writeFile(statePath, JSON.stringify(verified));
      }
      console.log(
        mode.startsWith("apply-")
          ? "Migration transaction completed."
          : "Migration verification passed.",
      );
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

run().catch((error: unknown) => {
  console.error(
    error instanceof ReleaseError
      ? error.message
      : "Database release failed. No credentials, SQL or row values are logged. Inspect the database separately.",
  );
  process.exitCode = 1;
});
