import assert from "node:assert/strict";
import test from "node:test";
import {
  isMatchInPlay,
  matchesInPlay,
  MATCH_IN_PLAY_WINDOW_MS,
  nextInPlayChange,
} from "./in-play.ts";

const kickoff = Date.parse("2026-12-17T12:00:00.000Z");
const fixture = (
  id: string,
  status: string,
  kickoffAt: string | null = new Date(kickoff).toISOString(),
) => ({ id, status, kickoffAt });

test("marks a scheduled match in play from kickoff until the window ends", () => {
  const match = fixture("a", "scheduled");
  assert.equal(isMatchInPlay(match, kickoff - 1), false);
  assert.equal(isMatchInPlay(match, kickoff), true);
  assert.equal(
    isMatchInPlay(match, kickoff + MATCH_IN_PLAY_WINDOW_MS - 1),
    true,
  );
  assert.equal(isMatchInPlay(match, kickoff + MATCH_IN_PLAY_WINDOW_MS), false);
});

test("trusts a stored live status and ignores settled or undated matches", () => {
  assert.equal(isMatchInPlay(fixture("a", "live"), kickoff - 1), true);
  assert.equal(isMatchInPlay(fixture("a", "live", null), kickoff), true);
  assert.equal(isMatchInPlay(fixture("b", "finished"), kickoff), false);
  assert.equal(isMatchInPlay(fixture("c", "postponed"), kickoff), false);
  assert.equal(isMatchInPlay(fixture("d", "cancelled"), kickoff), false);
  assert.equal(isMatchInPlay(fixture("e", "scheduled", null), kickoff), false);
});

test("lists the matches in play in the given order", () => {
  const later = new Date(kickoff + 60 * 60_000).toISOString();
  const fixtures = [
    fixture("late", "scheduled", later),
    fixture("now", "scheduled"),
    fixture("stored", "live"),
    fixture("done", "finished"),
  ];
  assert.deepEqual(matchesInPlay(fixtures, kickoff + 1), ["now", "stored"]);
  assert.deepEqual(matchesInPlay(fixtures, kickoff + 60 * 60_000), [
    "late",
    "now",
    "stored",
  ]);
});

test("schedules the next kickoff or window end of a scheduled match", () => {
  const later = new Date(kickoff + 30 * 60_000).toISOString();
  const fixtures = [
    fixture("a", "scheduled"),
    fixture("b", "scheduled", later),
    fixture("c", "live"),
    fixture("d", "scheduled", null),
  ];
  assert.equal(nextInPlayChange(fixtures, kickoff - 1), kickoff);
  assert.equal(nextInPlayChange(fixtures, kickoff), kickoff + 30 * 60_000);
  assert.equal(
    nextInPlayChange(fixtures, kickoff + 30 * 60_000),
    kickoff + MATCH_IN_PLAY_WINDOW_MS,
  );
  assert.equal(
    nextInPlayChange(fixtures, kickoff + 30 * 60_000 + MATCH_IN_PLAY_WINDOW_MS),
    undefined,
  );
});
