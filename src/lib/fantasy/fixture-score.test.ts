import assert from "node:assert/strict";
import test from "node:test";
import {
  canPublishFixtureScore,
  MAX_MATCH_SCORE,
  parseFixtureScore,
} from "./fixture-score.ts";

const openFixture = {
  status: "scheduled",
  kickedOff: true,
  hasPlayerStats: false,
  hasShootout: false,
  awaitingMatchImport: false,
  weekStatus: "open",
  scoreComplete: false,
};

test("full-time scores distinguish zero from blank, fractional and invalid values", () => {
  assert.equal(parseFixtureScore("0"), 0);
  assert.equal(parseFixtureScore("2"), 2);
  assert.equal(parseFixtureScore(String(MAX_MATCH_SCORE)), MAX_MATCH_SCORE);
  for (const value of [null, "", " ", "-1", "1.5", "2e1", "121", 0]) {
    assert.equal(parseFixtureScore(value), null);
  }
});

test("full-time score publication is independent of Provisional and can correct a pending result", () => {
  assert.equal(canPublishFixtureScore(openFixture), true);
  assert.equal(
    canPublishFixtureScore({ ...openFixture, status: "live" }),
    true,
  );
  assert.equal(
    canPublishFixtureScore({
      ...openFixture,
      status: "finished",
      awaitingMatchImport: true,
    }),
    true,
  );
});

test("full-time score publication protects ineligible fixtures and scored results", () => {
  for (const changes of [
    { kickedOff: false },
    { status: "postponed" },
    { status: "cancelled" },
    { status: "time_tbc" },
    { status: "finished" },
    { hasShootout: true },
    { hasPlayerStats: true },
    { weekStatus: "final" },
    { scoreComplete: true },
  ]) {
    assert.equal(canPublishFixtureScore({ ...openFixture, ...changes }), false);
  }
});
