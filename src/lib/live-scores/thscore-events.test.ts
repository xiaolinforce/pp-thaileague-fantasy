import assert from "node:assert/strict";
import test from "node:test";
import { readThscoreEvents } from "./thscore-events.ts";

const header = "var d_f=new Object();\r\n";
const matchId = "3117823";
const goal = "[1,45,5211,242260,0,2,'เจมส์ เบเรสฟอร์ด','',2,'',0,2,'']";
const yellow = "[3,55,67590,61,0,1,'O\\'Brien, J.','',0,'',1,2,'']";
const red = "[9,66,67590,72,0,1,'Alphonse &#201;.','',0,'',1,2,'']";

function feed(rows: string, id = matchId) {
  return `d_f[${id}]=[${rows}];\r\n`;
}

test("loads only the matched Thscore goals and cards, including valid unnamed events", async (t) => {
  t.mock.method(globalThis, "fetch", (url: URL, options: RequestInit) => {
    assert.equal(url.href, "https://th.thscore.today/gf/data/detailIn_th.js");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.referrerPolicy, "no-referrer");
    return new Response(
      header +
        feed(goal, `${matchId}9`) +
        feed(
          [
            goal,
            goal,
            yellow,
            red,
            "[7,78,5211,83,0,2,'Penalty scorer','',0,'',1,3,'']",
            "[8,83,67590,84,0,1,'Own goal scorer','',0,'',1,4,'']",
            "[2,89,5211,85,0,2,'Sent off','',0,'',1,4,'']",
            "[3,90,67590,0,0,1,'','',0,'',0,0,'']",
            "[1,90,67590,0,0,1,'','',1,'',2,4,'']",
            "[13,90,5211,86,0,2,'Missed penalty','',0,'',1,4,'']",
            "[3,90,67590,0,0,1,'   ','',1,'',0,0,'']",
            "[3,54,67590,96,0,1,'&#60;invalid&#62;','',0,'',1,2,'']",
          ].join(","),
        ) +
        "throw new Error('feed contents must stay inert');\r\n",
    );
  });
  const events = await readThscoreEvents(matchId, new AbortController().signal);
  assert.deepEqual(
    events?.map(({ kind, team, player, minute, detail }) => [
      kind,
      team,
      player,
      minute,
      detail,
    ]),
    [
      ["goal", "away", "เจมส์ เบเรสฟอร์ด", "45+2", undefined],
      ["yellow-card", "home", "O'Brien, J.", "55", undefined],
      ["red-card", "home", "Alphonse É.", "66", "second-yellow"],
      ["goal", "away", "Penalty scorer", "78", "penalty"],
      ["goal", "home", "Own goal scorer", "83", "own-goal"],
      ["red-card", "away", "Sent off", "89", undefined],
      ["yellow-card", "home", "", "90", undefined],
      ["goal", "home", "", "90+1", undefined],
    ],
  );
});

test("corrects the verified spelling only for the matching Thscore player", async (t) => {
  const phichitMatch = "3118011";
  const knownPlayer = "[1,15,4272,242259,0,2,'ยุทธกรบูรพา','',0,'',0,1,'']";
  const otherPlayer = knownPlayer.replace(",242259,", ",242258,");
  const tudorie =
    "[7,14,4272,117414,0,2,'อเล็กซานดรู  ทูโดรี่','',0,'',0,1,'']";
  const wanpraphao =
    "[1,54,26611,247939,0,2,'ชูดิษ์ วรรณประเพลา','',0,'',0,2,'']";
  t.mock.method(
    globalThis,
    "fetch",
    () =>
      new Response(
        header +
          feed(
            [knownPlayer, otherPlayer, tudorie, wanpraphao].join(","),
            phichitMatch,
          ),
      ),
  );
  const events = await readThscoreEvents(
    phichitMatch,
    new AbortController().signal,
  );
  assert.deepEqual(
    events?.map(({ player }) => player),
    ["ยศกร บูรพา", "ยุทธกรบูรพา", "อเล็กซานดรู ทูโดรี", "ชูคิด วรรณประเภา"],
  );
});

test("rejects duplicate, missing, malformed or wrongly identified feed rows", async (t) => {
  let body = header;
  let loads = 0;
  t.mock.method(globalThis, "fetch", () => {
    loads++;
    return new Response(body);
  });
  const read = (id = matchId) =>
    readThscoreEvents(id, new AbortController().signal);
  assert.equal(await read(`${matchId}].other`), null);
  assert.equal(loads, 0);

  for (body of [
    feed(goal),
    header,
    header + feed(goal) + feed(goal),
    header + feed(`${goal},invalid(),${red}`),
    header + feed(`${goal},`),
    header + feed(`${goal}]`),
  ]) {
    assert.equal(await read(), null);
  }
  body = header + feed("");
  assert.deepEqual(await read(), []);
});
