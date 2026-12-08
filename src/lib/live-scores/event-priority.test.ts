import assert from "node:assert/strict";
import test from "node:test";
import { selectLiveMatchEvents } from "./event-priority.ts";
import type { LiveMatchEvent } from "./model.ts";

const goal: LiveMatchEvent = {
  id: "sport-goal",
  kind: "goal",
  team: "away",
  minute: "47",
  player: "SportScore Player",
};
const yellow: LiveMatchEvent = {
  id: "flash-yellow",
  kind: "yellow-card",
  team: "home",
  minute: "21",
  player: "Flashscore Player",
};
const red: LiveMatchEvent = {
  id: "thscore-red",
  kind: "red-card",
  team: "away",
  minute: "45+2",
  player: "Thscore Player",
};
const score = { home: 0, away: 2, events: [goal], eventsSource: "sportscore" };

test("prefers SportScore, then Flashscore, then Thscore for each kind with a player name", () => {
  const events = selectLiveMatchEvents(score, {
    flashscore: [{ ...goal, id: "flash-goal", minute: "45+2" }, yellow],
    thscore: [
      { ...goal, id: "thscore-goal" },
      { ...yellow, id: "thscore-yellow" },
      red,
    ],
  });
  assert.deepEqual(
    events.map(({ id }) => id),
    ["flash-yellow", "thscore-red", "sport-goal"],
  );
});

test("uses named fallback events and ignores goals ahead of the verified score", () => {
  const scoreWithoutName = {
    ...score,
    away: 1,
    events: [{ ...goal, player: "" }],
  };
  const flashGoal = { ...goal, id: "flash-goal" };
  const thscoreGoal = { ...goal, id: "thscore-goal" };
  assert.deepEqual(
    selectLiveMatchEvents(scoreWithoutName, {
      flashscore: [flashGoal],
      thscore: [thscoreGoal],
    }),
    [flashGoal],
  );
  assert.deepEqual(
    selectLiveMatchEvents(scoreWithoutName, {
      flashscore: [flashGoal, { ...flashGoal, id: "goal-ahead" }],
      thscore: [thscoreGoal],
    }),
    [thscoreGoal],
  );
  assert.deepEqual(
    selectLiveMatchEvents(scoreWithoutName, {}),
    scoreWithoutName.events,
  );
});
