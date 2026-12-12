import { neon } from "@neondatabase/serverless";

import {
  assertQaTarget,
  targetQuery,
  type DatabaseTarget,
} from "../scripts/database-target.ts";

export async function getQaDatabase() {
  const branchId = process.env.E2E_NEON_BRANCH_ID?.trim();
  const databaseUrl = process.env.E2E_DATABASE_URL;
  if (!databaseUrl || !branchId || !/^br-[a-z0-9-]+$/.test(branchId)) {
    throw new Error(
      "Set E2E_DATABASE_URL and E2E_NEON_BRANCH_ID for a disposable PP Dev Neon branch.",
    );
  }
  const query = neon(databaseUrl);
  const [target] = await query.query(targetQuery);
  assertQaTarget(branchId, target as DatabaseTarget | undefined);
  return { branchId, databaseUrl, query };
}
