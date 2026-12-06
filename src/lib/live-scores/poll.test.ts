import assert from "node:assert/strict";
import test from "node:test";
import { createScorePoll } from "./poll.ts";
import {
  defaultProviders,
  liveProviders,
  orderedProviders,
} from "./sources.ts";

const fixture = {
  id: "match-a",
  kickoffAt: new Date(Date.now() - 20 * 60_000).toISOString(),
  status: "scheduled",
  competition: "Thai League 1",
  homeName: "Buriram United",
  awayName: "Port FC",
  homeThai: "บุรีรัมย์ ยูไนเต็ด",
  awayThai: "การท่าเรือ เอฟซี",
};

test("only requests enabled sources in priority order and stops after a verified score", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    calls.push(url.hostname);
    if (url.hostname !== "webws.365scores.com")
      return new Response(null, { status: 503 });
    return Response.json({
      games: [
        {
          competitionId: 475,
          startTime: fixture.kickoffAt,
          statusText: "1st Half",
          gameTime: 20,
          homeCompetitor: { name: "Buriram United", score: 1 },
          awayCompetitor: { name: "Thai Port FC", score: 0 },
        },
      ],
    });
  });
  const run = (keys: string[]) =>
    createScorePoll(
      orderedProviders(keys),
      new AbortController().signal,
      Date.now(),
    )({ ...fixture });
  assert.equal((await run([])).score, undefined);
  assert.deepEqual(calls, []);
  assert.equal(
    (await run(["flashscore", "365scores", "thscore"])).score?.source,
    "365scores",
  );
  assert.deepEqual(calls, ["th.thscore.today", "webws.365scores.com"]);
  calls.length = 0;
  await run(defaultProviders);
  assert.deepEqual([...new Set(calls)], ["sportscore.com", "th.thscore.today"]);
  assert.deepEqual(orderedProviders([...liveProviders].reverse()), [
    ...liveProviders,
  ]);
});

test("a cancelled poll cannot start new fallback requests", async (t) => {
  const controller = new AbortController();
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    calls.push(url.hostname);
    controller.abort();
    throw new Error("offline");
  });
  const poll = createScorePoll(liveProviders, controller.signal, Date.now());
  assert.equal((await poll({ ...fixture })).score, undefined);
  assert.deepEqual(calls, ["sportscore.com"]);
});
