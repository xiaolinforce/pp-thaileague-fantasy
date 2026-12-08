import assert from "node:assert/strict";
import test from "node:test";
import { liveFirstMatches } from "./live-first.ts";

const scheduled = (id: string) => ({ id, live: false, settled: false });
const finished = (id: string) => ({ id, live: false, settled: true });
const ids = (matches: { id: string }[]) => matches.map(({ id }) => id);

test("keeps kickoff order and the cap when nothing is live", () => {
  const matches = ["a", "b", "c", "d", "e", "f"].map(scheduled);
  assert.deepEqual(ids(liveFirstMatches(matches, new Map(), 5)), [
    "a",
    "b",
    "c",
    "d",
    "e",
  ]);
});

test("puts polled live matches first, then later kickoffs", () => {
  const matches = ["a", "b", "c", "d", "e", "f", "g"].map(scheduled);
  const scores = new Map([
    ["f", { phase: "live" as const }],
    ["g", { phase: "halftime" as const }],
  ]);
  assert.deepEqual(ids(liveFirstMatches(matches, scores, 5)), [
    "f",
    "g",
    "a",
    "b",
    "c",
  ]);
});

test("counts a stored live status until a poll reports full time", () => {
  const matches = [scheduled("a"), { id: "b", live: true, settled: false }];
  assert.deepEqual(ids(liveFirstMatches(matches, new Map(), 5)), ["b", "a"]);
  const finals = new Map([["b", { phase: "finished" as const }]]);
  assert.deepEqual(ids(liveFirstMatches(matches, finals, 5)), ["a", "b"]);
});

test("fills remaining places with upcoming kickoffs before results", () => {
  const matches = [
    finished("early-1"),
    finished("early-2"),
    scheduled("live"),
    scheduled("late-1"),
    scheduled("late-2"),
    scheduled("late-3"),
    scheduled("late-4"),
  ];
  const scores = new Map([["live", { phase: "second-half" as const }]]);
  assert.deepEqual(ids(liveFirstMatches(matches, scores, 5)), [
    "live",
    "late-1",
    "late-2",
    "late-3",
    "late-4",
  ]);
  assert.deepEqual(ids(liveFirstMatches(matches.slice(0, 4), scores, 5)), [
    "live",
    "late-1",
    "early-1",
    "early-2",
  ]);
});
