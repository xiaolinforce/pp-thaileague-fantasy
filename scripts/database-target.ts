import { sql } from "drizzle-orm";

const developmentProject = "frosty-band-65544074";
const developmentRoot = "br-late-block-a1ewumjr";
const productionProject = "lingering-butterfly-08105579";
const productionRoot = "br-floral-silence-azzesg4n";

export type DatabaseTarget = {
  project: string | null;
  branch: string | null;
  database: string;
};

export const targetQuery = `select current_setting('neon.project_id', true) as project,
       current_setting('neon.branch_id', true) as branch,
       current_database() as database`;
export const databaseTarget = sql.raw(targetQuery);

export function branchArgument() {
  return process.argv
    .find((arg) => arg.startsWith("--branch-id="))
    ?.slice("--branch-id=".length);
}

function matchingBranch(
  expected: string | null | undefined,
  target: DatabaseTarget | undefined,
) {
  if (
    !expected ||
    !/^br-[a-z0-9-]+$/.test(expected) ||
    target?.branch !== expected ||
    target.database !== "neondb"
  ) {
    throw new Error(
      "An explicit matching Neon branch ID and neondb are required.",
    );
  }
  return expected;
}

export function assertQaTarget(
  expected: string | null | undefined,
  target: DatabaseTarget | undefined,
  environment = process.env.NODE_ENV,
) {
  const branch = matchingBranch(expected, target);
  if (
    environment === "production" ||
    target?.project !== developmentProject ||
    branch === developmentRoot ||
    branch === productionRoot
  ) {
    throw new Error(
      "QA writes require a disposable PP Dev branch outside production.",
    );
  }
  return branch;
}

// Backfills are operator actions. Unlike QA resets, they can also target a
// confirmed shared branch. Release automation is restricted to PP Prod.
export function assertMaintenanceTarget(
  target: DatabaseTarget | undefined,
  requested = branchArgument(),
  release = process.env.NEON_PRODUCTION_BRANCH_ID,
) {
  const branch = matchingBranch(requested ?? release, target);
  if (release && (branch !== release || branch !== productionRoot)) {
    throw new Error("Production branch confirmation does not match.");
  }
  if (
    target?.project !==
    (branch === productionRoot ? productionProject : developmentProject)
  ) {
    throw new Error("Unexpected Neon project for maintenance.");
  }
  return branch;
}
