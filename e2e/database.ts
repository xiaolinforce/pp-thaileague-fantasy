import { neon } from "@neondatabase/serverless";

const sharedBranches = new Set([
  "br-late-block-a1ewumjr", // PP Dev development root
  "br-floral-silence-azzesg4n", // PP Prod production root
]);

export async function getQaDatabase() {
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

  const query = neon(databaseUrl);
  const [target] = await query`
    select current_setting('neon.branch_id', true) as branch,
           current_database() as database
  `;
  if (target?.branch !== branchId || target?.database !== "neondb") {
    throw new Error(
      "The connected database does not match the requested E2E branch and database.",
    );
  }
  return { branchId, databaseUrl, query };
}
