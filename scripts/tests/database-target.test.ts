import assert from "node:assert/strict";
import test from "node:test";
import { assertMaintenanceTarget, assertQaTarget } from "../database-target.ts";

const qa = {
  project: "frosty-band-65544074",
  branch: "br-disposable",
  database: "neondb",
};
const production = {
  project: "lingering-butterfly-08105579",
  branch: "br-floral-silence-azzesg4n",
  database: "neondb",
};

test("QA requires an exact PP Dev branch match outside production", () => {
  assert.equal(assertQaTarget(qa.branch, qa, "test"), qa.branch);
  for (const id of [undefined, null, "", "br-other", "invalid"])
    assert.throws(() => assertQaTarget(id, qa, "test"));
  assert.throws(() => assertQaTarget(qa.branch, qa, "production"));
  assert.throws(() => assertQaTarget(qa.branch, undefined, "test"));
  for (const target of [
    production,
    { ...qa, branch: "br-late-block-a1ewumjr" },
    { ...qa, branch: production.branch },
    { ...qa, database: "postgres" },
    { ...qa, project: null },
    { ...qa, project: production.project },
  ]) {
    assert.throws(() => assertQaTarget(target.branch, target, "test"));
  }
});

test("manual backfills require confirmation and releases require the production root", () => {
  assert.equal(assertMaintenanceTarget(qa, qa.branch, ""), qa.branch);
  assert.equal(
    assertMaintenanceTarget(production, production.branch, production.branch),
    production.branch,
  );
  assert.throws(() => assertMaintenanceTarget(qa, "", ""));
  assert.throws(() => assertMaintenanceTarget(qa, qa.branch, qa.branch));
  assert.throws(() =>
    assertMaintenanceTarget(qa, qa.branch, production.branch),
  );
  assert.throws(() =>
    assertMaintenanceTarget(
      { ...production, project: qa.project },
      production.branch,
      "",
    ),
  );
});
