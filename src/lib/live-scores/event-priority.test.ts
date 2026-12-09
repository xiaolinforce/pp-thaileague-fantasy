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

test("prefers FotMob and Flashscore when named reports are equally complete", () => {
  const events = selectLiveMatchEvents(score, {
    fotmob: [{ ...goal, id: "fotmob-goal", minute: "47" }],
    flashscore: [{ ...goal, id: "flash-goal", minute: "46" }, yellow],
    thscore: [
      { ...goal, id: "thscore-goal" },
      { ...yellow, id: "thscore-yellow" },
      red,
    ],
  });
  assert.deepEqual(
    events.map(({ id }) => id),
    ["flash-yellow", "thscore-red", "fotmob-goal"],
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

test("uses the more complete reliable report and keeps Thscore as a fallback", () => {
  const flashGoals = [goal, { ...goal, id: "flash-second-goal", minute: "63" }];
  const thscoreGoals = flashGoals.map((event) => ({
    ...event,
    id: `thscore-${event.id}`,
  }));
  const thscoreYellows = [yellow, { ...yellow, id: "thscore-second-yellow" }];
  assert.deepEqual(
    selectLiveMatchEvents(score, {
      fotmob: [{ ...goal, id: "fotmob-goal" }],
      flashscore: flashGoals,
      thscore: thscoreGoals,
    }),
    flashGoals,
  );
  assert.deepEqual(
    selectLiveMatchEvents(score, {
      thscore: [...thscoreGoals, ...thscoreYellows],
    }),
    [...thscoreYellows, goal],
  );
});

test("retains a goal reported for one club while selecting a more complete report for the other", () => {
  const namedAway = [goal, { ...goal, id: "fotmob-second", minute: "88" }];
  const otherHome = {
    ...goal,
    id: "flash-home",
    team: "home" as const,
    minute: "90+4",
    player: "",
  };
  assert.deepEqual(
    selectLiveMatchEvents(
      { ...score, home: 1 },
      {
        fotmob: namedAway,
        flashscore: [otherHome, { ...goal, id: "flash-first" }],
      },
    ),
    [...namedAway, otherHome],
  );
});
