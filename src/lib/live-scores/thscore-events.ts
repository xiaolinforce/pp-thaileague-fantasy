import type { LiveMatchEvent } from "./model";
import { readText } from "./providers";

const thscoreEvents = new URL(
  "https://th.thscore.today/gf/data/detailIn_th.js",
);
const eventTypes = new Map<string, Pick<LiveMatchEvent, "kind" | "detail">>([
  ["1", { kind: "goal" }],
  ["2", { kind: "red-card" }],
  ["3", { kind: "yellow-card" }],
  ["7", { kind: "goal", detail: "penalty" }],
  ["8", { kind: "goal", detail: "own-goal" }],
  ["9", { kind: "red-card", detail: "second-yellow" }],
]);
const verifiedNames = new Map([
  ["242259:ยุทธกรบูรพา", "ยศกร บูรพา"],
  ["117414:อเล็กซานดรู  ทูโดรี่", "อเล็กซานดรู ทูโดรี"],
  ["247939:ชูดิษ์ วรรณประเพลา", "ชูคิด วรรณประเภา"],
]);

function playerName(value: string, playerId: string) {
  const reportedName = value
    .replace(/\\(['\\])/g, "$1")
    .replace(/&#(\d{1,7});/g, (entity, digits: string) => {
      const point = Number(digits);
      return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    })
    .replace(/\s+\(Assist:[^)]*\)$/i, "")
    .trim();
  return verifiedNames.get(`${playerId}:${reportedName}`) ?? reportedName;
}

// The CDN exposes JavaScript assignments. Read only the literals belonging to
// the already matched fixture and keep the reported player side and minute.
function parseEvents(text: string, matchId: string) {
  if (!/^\uFEFF?var d_f=new Object\(\);\r?\n/.test(text)) return null;
  const prefix = `d_f[${matchId}]=`;
  const assignments = text
    .split(/\r?\n/)
    .filter((line) => line.startsWith(prefix));
  if (assignments.length !== 1) return null;
  const list = /^\[(.*)\];$/.exec(assignments[0].slice(prefix.length))?.[1];
  if (list === undefined) return null;

  const events = new Map<string, LiveMatchEvent>();
  const row =
    /(?:^|,)\[(\d+),(\d+),\d+,(\d+),\d+,(\d+),'((?:\\['\\]|[^'\\\r\n])*)','(?:\\['\\]|[^'\\\r\n])*',(\d+),'(?:\\['\\]|[^'\\\r\n])*',\d+,\d+,'(?:\\['\\]|[^'\\\r\n])*'\]/g;
  let offset = 0;
  for (const match of list.matchAll(row)) {
    if (match.index !== offset) return null;
    offset += match[0].length;
    const [, type, clock, playerId, side, name, addedTime] = match;
    const event = eventTypes.get(type);
    if (!event || (side !== "1" && side !== "2")) continue;
    const player = playerName(name, playerId);
    if (
      (!player && name !== "") ||
      player.length > 120 ||
      /[<>\p{Cc}]/u.test(player)
    )
      continue;

    const team = side === "1" ? "home" : "away";
    const time = Number(clock);
    const added = Number(addedTime);
    const minute =
      time > 0 && time <= 120 && added <= 30
        ? added > 0
          ? `${time}+${added}`
          : String(time)
        : undefined;
    const id = `thscore:${matchId}:${type}:${side}:${clock}:${addedTime}:${playerId === "0" ? player : playerId}`;
    events.set(id, { id, ...event, team, minute, player });
  }
  return offset === list.length ? [...events.values()] : null;
}

export async function readThscoreEvents(
  matchId: string,
  signal: AbortSignal,
): Promise<readonly LiveMatchEvent[] | null> {
  if (!/^[1-9]\d{0,11}$/.test(matchId)) return null;
  const text = await readText(thscoreEvents, signal);
  if (!text || text.length > 512 * 1024) return null;
  return parseEvents(text, matchId);
}
