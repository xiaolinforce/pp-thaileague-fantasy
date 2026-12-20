import type { InspectProviderMatch } from "./inspection-evidence";
import type {
  LiveFixture,
  LiveMatchEvent,
  LivePhase,
  ScoreObservation,
} from "./model";
import {
  matchPublishedTeams,
  matchesPublishedTeamSide,
  sportScoreLookupSlugs,
  type LiveTeamSides,
} from "./team-identity";

export type ProviderFixture = LiveFixture & {
  homeName: string;
  homeThai?: string | null;
  awayThai?: string | null;
  awayName: string;
  competition: string;
  organizerMatchId?: string | null;
  organizerTournamentId?: string | null;
  teamAliases?: LiveTeamSides;
};

type ProviderFailure = {
  reason:
    | "aborted"
    | "ambiguous-match"
    | "discovery-backoff"
    | "http-error"
    | "invalid-json"
    | "invalid-payload"
    | "invalid-score"
    | "match-mismatch"
    | "match-not-found"
    | "missing-team-identity"
    | "network-error"
    | "no-playing-phase"
    | "rate-limit-backoff"
    | "search-unavailable"
    | "stale-data"
    | "timeout"
    | "unsupported-competition"
    | "unexpected-error";
  httpStatus?: number;
};

export type ProviderDiagnostic = ProviderFailure & {
  stage: "team-lookup" | "match" | "provider";
};

type ProviderRead = {
  data?: unknown;
  text?: string;
  snapshot?: ReturnType<typeof parseThscore>;
  failure?: ProviderFailure;
  stopDiscovery?: boolean;
};

const sportScore = "https://sportscore.com/api/widget/";
const thscore = "https://th.thscore.today/gf/data/bf_th_nt.js";
const retryAfter = new Map<string, number>();
const requests = new WeakMap<AbortSignal, Map<string, Promise<ProviderRead>>>();
const matchIds = new WeakMap<ProviderFixture, string>();
const nextDiscovery = new WeakMap<ProviderFixture, number>();

const tournamentNames: Record<string, string> = {
  "224": "thai-league-1",
  "208": "thai-league-2",
  "226": "thai-league-2",
  "213": "thai-fa-cup",
  "230": "thai-fa-cup",
  "214": "thai-league-cup",
  "231": "thai-league-cup",
};

export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function slug(value: unknown) {
  return typeof value === "string"
    ? value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    : "";
}

export function count(value: unknown) {
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0
    ? n
    : undefined;
}

// Keep the numeric clock for score reconciliation. Only format added time
// when the provider identifies the half, never from a generic "live" label.
export function regulationClock(minute: number | undefined, base: 45 | 90) {
  return {
    minute,
    ...(minute !== undefined &&
      minute > base &&
      minute <= base + 30 && {
        stoppageMinute: base + "+" + (minute - base),
      }),
  };
}

function requestFailure(
  signal: AbortSignal,
  reason: "network-error" | "invalid-json",
): ProviderRead {
  if (signal.aborted) {
    return {
      data: null,
      failure: {
        reason: signal.reason?.name === "TimeoutError" ? "timeout" : "aborted",
      },
      stopDiscovery: true,
    };
  }
  return { data: null, failure: { reason }, stopDiscovery: true };
}

async function fetchData(
  url: URL,
  signal: AbortSignal,
  inspectThscore = false,
): Promise<ProviderRead> {
  if (signal.aborted) return requestFailure(signal, "network-error");
  if ((retryAfter.get(url.origin) ?? 0) > Date.now())
    return {
      data: null,
      failure: { reason: "rate-limit-backoff", httpStatus: 429 },
    };
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: url.origin === "https://sportscore.com" ? "default" : "no-store",
    });
  } catch {
    return requestFailure(signal, "network-error");
  }
  if (response.status === 429) {
    const retry = response.headers.get("Retry-After");
    const seconds = count(retry);
    const at =
      seconds === undefined
        ? Date.parse(retry ?? "")
        : Date.now() + seconds * 1000;
    retryAfter.set(
      url.origin,
      Math.max(
        retryAfter.get(url.origin) ?? 0,
        Date.now() + 60_000,
        Number.isFinite(at) ? at : 0,
      ),
    );
  }
  if (!response.ok)
    return {
      data: null,
      failure: { reason: "http-error", httpStatus: response.status },
    };
  try {
    if (url.href === thscore)
      return { snapshot: parseThscore(await response.text(), inspectThscore) };
    if (url.origin !== "https://sportscore.com")
      return { text: await response.text() };
    return { data: await response.json() };
  } catch {
    return requestFailure(signal, "invalid-json");
  }
}

async function readData(
  url: URL,
  signal: AbortSignal,
  stage: ProviderDiagnostic["stage"],
  diagnostics?: ProviderDiagnostic[],
  inspectThscore = false,
) {
  const batch =
    requests.get(signal) ?? new Map<string, Promise<ProviderRead>>();
  requests.set(signal, batch);
  const key = inspectThscore ? `${url.href}#inspect` : url.href;
  let pending = batch.get(key);
  if (!pending) {
    pending = fetchData(url, signal, inspectThscore);
    batch.set(key, pending);
  }
  const result = await pending;
  if (result.failure) diagnostics?.push({ stage, ...result.failure });
  return result;
}

export async function readText(
  url: URL,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
) {
  const result = await readData(url, signal, "match", diagnostics);
  return result.text ?? null;
}

function sportScoreUrl(resource: "team" | "match", key: string) {
  const url = new URL(resource + "/", sportScore);
  url.searchParams.set("sport", "football");
  if (resource === "team") {
    url.searchParams.set("slug", key);
    url.searchParams.set("limit", "30");
  } else {
    url.searchParams.set("id", key);
  }
  return url;
}

const competitionAliases: Record<string, string> = {
  "fa-cup": "thai-fa-cup",
  "chang-fa-cup": "thai-fa-cup",
  "king-s-cup": "thai-king-s-cup",
  "league-cup": "thai-league-cup",
  "shopee-cup": "asean-club-championship-shopee-cup",
  "asean-club-championship": "asean-club-championship-shopee-cup",
};

export function competitionSlug(fixture: ProviderFixture) {
  const name = slug(fixture.competition)
    .replace(/(?:^20\d{2}(?:-\d{2,4})?-|-20\d{2}(?:-\d{2,4})?$)/g, "")
    .replace(/^\d+(?:st|nd|rd|th)-(?=king-s-cup$)/, "");
  return (
    tournamentNames[fixture.organizerTournamentId ?? ""] ??
    competitionAliases[name] ??
    name
  );
}

export function isUndecidedCupFinal(
  fixture: ProviderFixture,
  score: ScoreObservation,
) {
  return (
    score.phase === "finished" &&
    competitionSlug(fixture) === "thai-league-cup" &&
    score.home === score.away &&
    (score.homePens === undefined ||
      score.awayPens === undefined ||
      score.homePens === score.awayPens)
  );
}

function isSportScoreKickoff(
  row: unknown,
  fixture: ProviderFixture,
): row is Record<string, unknown> {
  return (
    record(row) &&
    typeof row.time === "string" &&
    Date.parse(row.time) === Date.parse(fixture.kickoffAt ?? "")
  );
}

function isSportScoreSlot(
  row: unknown,
  fixture: ProviderFixture,
): row is Record<string, unknown> {
  const competition = competitionSlug(fixture);
  return (
    isSportScoreKickoff(row, fixture) &&
    !!competition &&
    slug(row.competition) === competition
  );
}

function matchesSportScoreTeams(
  row: Record<string, unknown>,
  fixture: ProviderFixture,
) {
  return matchPublishedTeams(
    fixture,
    "sportscore",
    { name: row.home },
    { name: row.away },
  );
}

function isSportScoreFixture(
  row: unknown,
  fixture: ProviderFixture,
): row is Record<string, unknown> {
  return isSportScoreSlot(row, fixture) && matchesSportScoreTeams(row, fixture);
}

function inspectSportScoreMatch(
  inspect: InspectProviderMatch,
  row: Record<string, unknown>,
  updated: unknown,
  teamMismatch?: true,
) {
  if (
    typeof row.home !== "string" ||
    typeof row.away !== "string" ||
    typeof row.time !== "string"
  )
    return;
  const observedAt = typeof updated === "string" ? Date.parse(updated) : NaN;
  const status =
    row.status === "upcoming" || row.status === "scheduled"
      ? "scheduled"
      : row.status === "postponed" || row.status === "cancelled"
        ? row.status
        : undefined;
  inspect({
    home: row.home,
    away: row.away,
    kickoffAt: Date.parse(row.time),
    ...(Number.isFinite(observedAt) && { observedAt }),
    ...(status && { status }),
    ...(teamMismatch && { teamMismatch }),
  });
}

function isSportScoreAliasCandidate(
  row: unknown,
  fixture: ProviderFixture,
): row is Record<string, unknown> {
  if (!isSportScoreSlot(row, fixture)) return false;
  const home = { name: row.home };
  const away = { name: row.away };
  return (
    matchesPublishedTeamSide(fixture, "sportscore", "home", home, away) !==
    matchesPublishedTeamSide(fixture, "sportscore", "away", home, away)
  );
}

function sportScoreMatchId(row: Record<string, unknown>) {
  // Only extract the ID. Never fetch a URL supplied by a remote feed.
  return typeof row.url === "string"
    ? /^\/football\/match\/[a-z0-9-]+\/([a-z0-9]+)\/$/.exec(row.url)?.[1]
    : undefined;
}

function sportPhase(row: Record<string, unknown>): LivePhase | null {
  const label = slug(row.status_text);
  if (row.status === "finished" && label === "finished") return "finished";
  if (row.status !== "live") return null;
  switch (label) {
    case "1st-half":
    case "live":
    case "in-play":
      return "live";
    case "2nd-half":
      return "second-half";
    case "halftime":
    case "half-time":
    case "ht":
      return "halftime";
    case "extra-time":
    case "extra-time-1st-half":
    case "extra-time-2nd-half":
      return "extra-time";
    case "extra-time-half-time":
      return "extra-halftime";
    case "penalties":
    case "penalty-shootout":
      return "penalties";
    default:
      return null;
  }
}

const sportEventTypes = {
  goal: { kind: "goal" },
  "own-goal": { kind: "goal", detail: "own-goal" },
  "penalty-goal": { kind: "goal", detail: "penalty" },
  "yellow-card": { kind: "yellow-card" },
  "red-card": { kind: "red-card" },
} satisfies Record<string, Pick<LiveMatchEvent, "kind" | "detail">>;

function sportMatchEvents(incidents: readonly Record<string, unknown>[]) {
  const events = new Map<string, LiveMatchEvent>();
  for (const incident of incidents.slice(0, 120)) {
    const type = slug(incident.type);
    if (!Object.hasOwn(sportEventTypes, type)) continue;
    const event = sportEventTypes[type as keyof typeof sportEventTypes];
    if (
      event.kind === "goal"
        ? incident.is_goal !== true
        : incident.is_card !== true
    )
      continue;
    const team = incident.side;
    if (team !== "home" && team !== "away") continue;
    const time = count(incident.time);
    const minute = time !== undefined && time <= 180 ? String(time) : undefined;
    const player =
      typeof incident.player === "string"
        ? incident.player.trim().slice(0, 100)
        : "";
    const id = JSON.stringify([type, team, minute, player]);
    events.set(id, { ...event, id, team, minute, player });
  }
  return [...events.values()];
}

function sportObservation(
  row: Record<string, unknown>,
  updated: unknown,
  diagnostics?: ProviderDiagnostic[],
): ScoreObservation | null {
  const phase = sportPhase(row);
  if (!phase) {
    diagnostics?.push({ stage: "match", reason: "no-playing-phase" });
    return null;
  }
  const home = count(row.home_score);
  const away = count(row.away_score);
  const observedAt = typeof updated === "string" ? Date.parse(updated) : NaN;
  if (
    home === undefined ||
    away === undefined ||
    !Number.isFinite(observedAt)
  ) {
    diagnostics?.push({ stage: "match", reason: "invalid-score" });
    return null;
  }
  const incidents = Array.isArray(row.incidents)
    ? row.incidents.filter(record)
    : [];
  const events = sportMatchEvents(incidents);
  const firstKick = incidents.findIndex((event) =>
    slug(event.type).startsWith("penalty-shootout-"),
  );
  if (firstKick >= 0 || phase === "penalties") {
    if (firstKick < 0 || (phase !== "penalties" && phase !== "finished")) {
      diagnostics?.push({ stage: "match", reason: "invalid-score" });
      return null;
    }
    // Some completed shootouts have a headline total that includes kicks.
    // Goal incidents carry separate cumulative scores before and during the shootout.
    const lastGoal = incidents
      .slice(0, firstKick)
      .findLast((event) => event.is_goal === true);
    const lastKick = incidents.findLast(
      (event) => slug(event.type) === "penalty-shootout-goal",
    );
    const normalHome = count(lastGoal?.home_score);
    const normalAway = count(lastGoal?.away_score);
    const homePens = count(lastKick?.home_score);
    const awayPens = count(lastKick?.away_score);
    if (
      normalHome === undefined ||
      normalAway === undefined ||
      homePens === undefined ||
      awayPens === undefined ||
      (phase === "finished" && homePens === awayPens)
    ) {
      diagnostics?.push({ stage: "match", reason: "invalid-score" });
      return null;
    }
    return {
      source: "sportscore",
      phase,
      home: normalHome,
      away: normalAway,
      homePens,
      awayPens,
      observedAt,
      ...(events.length && { events, eventsSource: "sportscore" }),
    };
  }
  const verifyCupExtraTime =
    (phase === "extra-time" || phase === "extra-halftime") &&
    slug(row.competition) === "thai-league-cup";
  const verifyCupOrLeagueFinal =
    phase === "finished" && row.competition !== "Thai League 1";
  // SportScore can add the regulation totals to its cumulative extra-time score.
  if (home + away > 0 && (verifyCupExtraTime || verifyCupOrLeagueFinal)) {
    const lastGoal = incidents.findLast((event) => event.is_goal === true);
    if (
      count(lastGoal?.home_score) !== home ||
      count(lastGoal?.away_score) !== away
    ) {
      diagnostics?.push({ stage: "match", reason: "invalid-score" });
      return null;
    }
  }
  const clock = row.live_minute;
  // SportScore can mark stoppage time without specifying the added minutes.
  const added =
    typeof clock === "string" && /^(45|90|105|120)\+\d{0,2}$/.test(clock);
  const minute = count(clock);
  const half = slug(row.status_text);
  return {
    source: "sportscore",
    phase,
    home,
    away,
    observedAt,
    ...(half === "1st-half" || half === "2nd-half"
      ? regulationClock(minute, half === "1st-half" ? 45 : 90)
      : { minute }),
    ...(added && { stoppageMinute: clock }),
    ...(events.length && { events, eventsSource: "sportscore" }),
  };
}

async function discoverMatch(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<string | null> {
  if ((nextDiscovery.get(fixture) ?? 0) > Date.now()) {
    diagnostics?.push({ stage: "team-lookup", reason: "discovery-backoff" });
    return null;
  }
  const teams = sportScoreLookupSlugs(fixture);
  if (!teams.length || teams.some((name) => !name)) {
    diagnostics?.push({
      stage: "team-lookup",
      reason: "missing-team-identity",
    });
    return null;
  }
  const otherCompetitionIds = new Set<string>();
  for (const team of new Set(teams)) {
    const { data, failure, stopDiscovery } = await readData(
      sportScoreUrl("team", team),
      signal,
      "team-lookup",
      diagnostics,
    );
    if (stopDiscovery) return null;
    if (failure) continue;
    if (
      !record(data) ||
      data.sport !== "football" ||
      !Array.isArray(data.matches)
    ) {
      diagnostics?.push({ stage: "team-lookup", reason: "invalid-payload" });
      continue;
    }
    const matches = data.matches.filter((row) =>
      isSportScoreFixture(row, fixture),
    );
    let row = matches[0];
    if (matches.length > 1) {
      // An unplayed listing can survive alongside the actual match.
      // Select a sole playing report only when all other rows have no score
      // and are explicitly unplayed. The detail reader rechecks its identity.
      const played = matches.filter(
        (candidate) =>
          sportPhase(candidate) !== null &&
          count(candidate.home_score) !== undefined &&
          count(candidate.away_score) !== undefined,
      );
      if (
        played.length !== 1 ||
        !matches.every(
          (candidate) =>
            candidate === played[0] ||
            ((candidate.status === "upcoming" ||
              candidate.status === "scheduled") &&
              slug(candidate.status_text) === "not-started" &&
              candidate.home_score == null &&
              candidate.away_score == null),
        )
      ) {
        diagnostics?.push({ stage: "team-lookup", reason: "ambiguous-match" });
        return null;
      }
      row = played[0];
    }
    if (!record(row)) {
      if (inspect) {
        for (const candidate of data.matches) {
          if (isSportScoreAliasCandidate(candidate, fixture)) {
            inspectSportScoreMatch(inspect, candidate, data.updated, true);
          } else if (
            isSportScoreKickoff(candidate, fixture) &&
            matchesSportScoreTeams(candidate, fixture)
          ) {
            const id = sportScoreMatchId(candidate);
            if (id) otherCompetitionIds.add(id);
          }
        }
      }
      diagnostics?.push({ stage: "team-lookup", reason: "match-not-found" });
      continue;
    }
    const id = sportScoreMatchId(row);
    if (!id) {
      diagnostics?.push({ stage: "team-lookup", reason: "invalid-payload" });
      continue;
    }
    matchIds.set(fixture, id);
    return id;
  }
  if (otherCompetitionIds.size === 1) {
    return otherCompetitionIds.values().next().value ?? null;
  }
  if (otherCompetitionIds.size > 1)
    diagnostics?.push({ stage: "team-lookup", reason: "ambiguous-match" });
  if (!signal.aborted) nextDiscovery.set(fixture, Date.now() + 60_000);
  return null;
}

export async function readSportScore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const matchId =
    matchIds.get(fixture) ??
    (await discoverMatch(fixture, signal, diagnostics, inspect));
  if (!matchId) return null;
  const { data, failure } = await readData(
    sportScoreUrl("match", matchId),
    signal,
    "match",
    diagnostics,
  );
  if (failure) return null;
  if (!record(data) || data.sport !== "football" || !record(data.match)) {
    diagnostics?.push({ stage: "match", reason: "invalid-payload" });
    return null;
  }
  if (!isSportScoreFixture(data.match, fixture) || data.match.id !== matchId) {
    if (
      inspect &&
      data.match.id === matchId &&
      isSportScoreKickoff(data.match, fixture)
    ) {
      if (matchesSportScoreTeams(data.match, fixture)) {
        inspectSportScoreMatch(inspect, data.match, data.updated);
        diagnostics?.push({
          stage: "match",
          reason: "unsupported-competition",
        });
        return null;
      }
      if (isSportScoreAliasCandidate(data.match, fixture))
        inspectSportScoreMatch(inspect, data.match, data.updated, true);
    }
    diagnostics?.push({ stage: "match", reason: "match-mismatch" });
    return null;
  }
  if (inspect) inspectSportScoreMatch(inspect, data.match, data.updated);
  const score = sportObservation(data.match, data.updated, diagnostics);
  if (score && isUndecidedCupFinal(fixture, score)) {
    diagnostics?.push({ stage: "match", reason: "invalid-score" });
    return null;
  }
  return score;
}

// The feed is JavaScript. Parse only the expected literal fields as text.
// B indices change with each snapshot, whereas the competition IDs are stable.
const thscoreLeagueCupId = "1119";
const thscoreShopeeCupId = "2574";
const thscoreLeagues = new Map([
  ["thai-league-1", "700"],
  ["thai-league-2", "1048"],
  ["thai-league-cup", thscoreLeagueCupId],
  ["asean-club-championship-shopee-cup", thscoreShopeeCupId],
]);
const thscoreLeagueIds = new Set(thscoreLeagues.values());
const thscoreDiscoveryLeagues = new Map([
  ...thscoreLeagues,
  ["thai-fa-cup", "882"],
]);

const thscorePhases = new Map<string, LivePhase>([
  ["1", "live"],
  ["2", "halftime"],
  ["3", "second-half"],
  ["-1", "finished"],
]);
const thscoreCupLivePhases = new Map<string, LivePhase>([
  ["4", "extra-time"],
  ["5", "penalties"],
]);

function parseThscore(text: string, inspect: boolean) {
  const created = /^var lastCreateTime_bfIndex="([\d-]+) ([\d:]+)";/m.exec(
    text,
  );
  if (!created) return null;
  // The publisher timestamps the file in UTC+8 and the two match clocks in UTC.
  const observedAt = Date.parse(created[1] + "T" + created[2] + "+08:00");
  if (!Number.isFinite(observedAt)) return null;
  const leagues = new Map<string, string>();
  for (const [, index, id] of text.matchAll(/^B\[(\d+)\]=\[(\d+),/gm)) {
    if (inspect || thscoreLeagueIds.has(id)) leagues.set(index, id);
  }
  const games = [];
  // Scheduled rows can identify a match before the score fields are populated.
  // Public polling still consumes only rows with both numeric score fields.
  const pattern =
    /^A\[\d+\]=\[(\d+),(\d+),(\d+),(\d+),'([^'\r\n]+)','([^'\r\n]+)','([\d-]+ [\d:]+)','([\d: -]*)',(-?\d+),(\d+|null|-)?,(\d+|null|-)?,([^\r\n]*)/gm;
  for (const [
    ,
    matchId,
    index,
    homeId,
    awayId,
    home,
    away,
    start,
    period,
    status,
    homeGoals,
    awayGoals,
    tail,
  ] of text.matchAll(pattern)) {
    const league = leagues.get(index);
    if (!league) continue;
    if (!inspect && (!/^\d+$/.test(homeGoals) || !/^\d+$/.test(awayGoals)))
      continue;
    games.push({
      matchId,
      league,
      home,
      away,
      homeId,
      awayId,
      kickoff: Date.parse(start.replace(" ", "T") + "Z"),
      period: Date.parse(period.replace(" ", "T") + "Z"),
      status,
      homeScore: count(homeGoals),
      awayScore: count(awayGoals),
      // Column 24 is a quoted explanation with separate match and shootout goals.
      cupDetails:
        (league === thscoreLeagueCupId || league === thscoreShopeeCupId) &&
        (status === "-1" || thscoreCupLivePhases.has(status))
          ? /^(?:(?:[^,'\r\n]*|'[^'\r\n]*'),){13}'([^'\r\n]*)',/.exec(tail)?.[1]
          : undefined,
    });
  }
  return { observedAt, games };
}

function thscoreCupExtraTime(home: number, away: number, details?: string) {
  const explanation = details?.split("|").at(-1);
  const ongoing =
    explanation && /^90,(\d+-\d+);;3,(\d+)-(\d+);;$/.exec(explanation);
  if (!ongoing || home !== away || ongoing[1] !== `${home}-${away}`)
    return null;
  const extraHome = count(ongoing[2]);
  const extraAway = count(ongoing[3]);
  return extraHome !== undefined &&
    extraAway !== undefined &&
    extraHome >= home &&
    extraAway >= away
    ? { home: extraHome, away: extraAway }
    : null;
}

function thscoreCupShootout(home: number, away: number, details?: string) {
  const explanation = details?.split("|").at(-1);
  const shootout =
    explanation &&
    /^90,(\d+-\d+);;2,(\d+)-(\d+);(\d+)-(\d+);$/.exec(explanation);
  if (!shootout || home !== away || shootout[1] !== `${home}-${away}`)
    return null;
  const extraHome = count(shootout[2]);
  const extraAway = count(shootout[3]);
  const homePens = count(shootout[4]);
  const awayPens = count(shootout[5]);
  if (
    extraHome === undefined ||
    extraAway === undefined ||
    extraHome !== extraAway ||
    extraHome < home ||
    homePens === undefined ||
    awayPens === undefined
  )
    return null;
  return { home: extraHome, away: extraAway, homePens, awayPens };
}

function thscoreCupFinal(home: number, away: number, details?: string) {
  const explanation = details?.split("|").at(-1);
  if (explanation === undefined) return null;
  if (/^;*$/.test(explanation)) return home === away ? null : { home, away };

  const result = /^90,(\d+-\d+);;1,(\d+)-(\d+);(?:(\d+)-(\d+))?;([12])$/.exec(
    explanation,
  );
  if (!result || result[1] !== `${home}-${away}` || home !== away) return null;
  const extraHome = count(result[2]);
  const extraAway = count(result[3]);
  if (
    extraHome === undefined ||
    extraAway === undefined ||
    extraHome < home ||
    extraAway < away
  )
    return null;

  const winner = result[6];
  if (extraHome !== extraAway) {
    return !result[4] && winner === (extraHome > extraAway ? "1" : "2")
      ? { home: extraHome, away: extraAway }
      : null;
  }
  const homePens = count(result[4]);
  const awayPens = count(result[5]);
  if (
    homePens === undefined ||
    awayPens === undefined ||
    homePens === awayPens ||
    winner !== (homePens > awayPens ? "1" : "2")
  )
    return null;
  return { home: extraHome, away: extraAway, homePens, awayPens };
}

async function findThscoreGame(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
) {
  const competition = competitionSlug(fixture);
  const scoreLeague = thscoreLeagues.get(competition);
  if (!scoreLeague && !inspect) return null;
  const { snapshot, failure } = await readData(
    new URL(thscore),
    signal,
    "match",
    diagnostics,
    !!inspect,
  );
  if (failure) return null;
  if (!snapshot) {
    diagnostics?.push({ stage: "match", reason: "invalid-payload" });
    return null;
  }
  const { observedAt, games } = snapshot;
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  const slot = games.filter(
    (game) =>
      game.kickoff === kickoff && (inspect || game.league === scoreLeague),
  );
  const matchingTeams = slot.filter((game) =>
    matchPublishedTeams(
      fixture,
      "thscore",
      { name: game.home, id: game.homeId },
      { name: game.away, id: game.awayId },
    ),
  );
  const league = thscoreDiscoveryLeagues.get(competition);
  const matchingLeague = matchingTeams.filter((game) => game.league === league);
  const matching = matchingLeague.length ? matchingLeague : matchingTeams;
  if (inspect) {
    const candidates = matching.length
      ? matching
      : slot.filter((game) => game.league === league);
    for (const game of candidates) {
      const teamMismatch = !matching.length;
      if (teamMismatch) {
        const home = { name: game.home, id: game.homeId };
        const away = { name: game.away, id: game.awayId };
        if (
          game.homeId === game.awayId ||
          matchesPublishedTeamSide(fixture, "thscore", "home", home, away) ===
            matchesPublishedTeamSide(fixture, "thscore", "away", home, away)
        )
          continue;
      }
      inspect({
        home: game.home,
        away: game.away,
        homeId: game.homeId,
        awayId: game.awayId,
        kickoffAt: game.kickoff,
        observedAt,
        ...(game.status === "0" && { status: "scheduled" }),
        ...(teamMismatch && { teamMismatch: true }),
      });
    }
  }
  if (matching.length !== 1) {
    diagnostics?.push({
      stage: "match",
      reason: matching.length ? "ambiguous-match" : "match-not-found",
    });
    return null;
  }
  const [game] = matching;
  if (game.league !== scoreLeague) {
    diagnostics?.push({ stage: "match", reason: "unsupported-competition" });
    return null;
  }
  return { game, observedAt };
}

export async function findThscoreMatchId(
  fixture: ProviderFixture,
  signal: AbortSignal,
) {
  return (await findThscoreGame(fixture, signal))?.game.matchId;
}

export async function readThscore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const matched = await findThscoreGame(fixture, signal, diagnostics, inspect);
  if (!matched) return null;
  const { game, observedAt } = matched;
  const cup = game.league === thscoreLeagueCupId;
  const phase =
    thscorePhases.get(game.status) ??
    (cup ? thscoreCupLivePhases.get(game.status) : undefined);
  if (!phase || game.homeScore === undefined || game.awayScore === undefined) {
    diagnostics?.push({ stage: "match", reason: "no-playing-phase" });
    return null;
  }
  // Only regulation scores are supported for this competition. Do not use a
  // headline final when the separate score explanation indicates another stage.
  if (
    game.league === thscoreShopeeCupId &&
    phase === "finished" &&
    !/^;*$/.test(game.cupDetails ?? "?")
  ) {
    diagnostics?.push({ stage: "match", reason: "invalid-score" });
    return null;
  }
  // The board sometimes switches its headline to full time before the
  // separately reported shootout has concluded.
  const pendingShootout =
    cup && phase === "finished"
      ? thscoreCupShootout(game.homeScore, game.awayScore, game.cupDetails)
      : null;
  const score =
    pendingShootout ??
    (cup && phase === "finished"
      ? thscoreCupFinal(game.homeScore, game.awayScore, game.cupDetails)
      : phase === "extra-time"
        ? thscoreCupExtraTime(game.homeScore, game.awayScore, game.cupDetails)
        : phase === "penalties"
          ? thscoreCupShootout(game.homeScore, game.awayScore, game.cupDetails)
          : { home: game.homeScore, away: game.awayScore });
  if (!score) {
    diagnostics?.push({ stage: "match", reason: "invalid-score" });
    return null;
  }
  const elapsed = Math.floor((observedAt - game.period) / 60000);
  const minute =
    (phase === "live" || phase === "second-half") &&
    elapsed >= 0 &&
    elapsed < 70
      ? elapsed + (phase === "second-half" ? 46 : 1)
      : undefined;
  return {
    source: "thscore",
    phase: pendingShootout ? "penalties" : phase,
    ...score,
    observedAt,
    ...regulationClock(minute, phase === "second-half" ? 90 : 45),
  };
}
