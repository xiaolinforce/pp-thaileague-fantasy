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

  // The scenario checks the connected Neon branch ID before resetting any data.
  process.env.DATABASE_URL = databaseUrl;
  const { runFantasyScenarioCli } =
    await import("../scripts/scenarios/fantasy-scenarios.ts");
  await runFantasyScenarioCli(["gw1-before", `--branch-id=${branchId}`]);
}

prepare().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "E2E fixture setup failed.",
  );
  process.exitCode = 1;
});
