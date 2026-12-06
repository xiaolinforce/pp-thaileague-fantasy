import type { LiveFixture, LivePhase, ScoreObservation } from "./model";

export type ProviderFixture = LiveFixture & {
  homeName: string;
  awayName: string;
  competition: string;
  organizerMatchId?: string | null;
  organizerTournamentId?: string | null;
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
    | "missing-match-id"
    | "missing-team-identity"
    | "network-error"
    | "no-playing-phase"
    | "rate-limit-backoff"
    | "timeout"
    | "unexpected-error";
  httpStatus?: number;
};

export type ProviderDiagnostic = ProviderFailure & {
  stage: "team-lookup" | "match" | "provider";
};

type JsonRead = {
  data: unknown;
  failure?: ProviderFailure;
  stopDiscovery?: boolean;
};

const sportScore = "https://sportscore.com/api/widget/";
const organizer =
  "https://competition.tl.prod.c0d1um.io/thaileague/api/match-day-match-public/";
const retryAfter = new Map<string, number>();
const requests = new WeakMap<AbortSignal, Map<string, Promise<JsonRead>>>();
const matchIds = new WeakMap<ProviderFixture, string>();
const nextDiscovery = new WeakMap<ProviderFixture, number>();

const teamAliases = new Map(
  Object.entries({
    "singha-chiangrai-united": "chiangrai-united",
    "uthai-thani-fc": "uthai-thani-forest",
    "lamphun-warrior": "lamphun-warriors",
    "sukhothai-fc": "sukhothai",
    "pattani-fc": "pattani",
    "nakhonpathom-united": "nakhon-pathom-fc",
    "nakhon-pathom-united": "nakhon-pathom-fc",
    "mahasarakham-cc-fc": "mahasarakham-sbt-fc",
    "police-tero-fc": "bec-tero-sasana",
    "uttaradit-fc": "tpf-uttaradit",
    "phrae-united": "phrae-united-fc",
    "pattaya-united": "pattaya-discovery-united-fc",
    "khon-kaen-united": "khonkaen-united",
    "nakhonratchasima-mazda-fc": "nakhon-ratchasima-mazda-fc",
    "chiangmai-united": "chiangmai-united-fc",
    "chainat-hornbill": "chainat-hornbill-fc",
    "kyoto-sanga-fc": "kyoto-sanga",
    "beijing-fc": "beijing-guoan",
    "adelaide-united-fc": "adelaide-united",
  }),
);

const tournamentNames: Record<string, string> = {
  "224": "thai-league-1",
  "208": "thai-league-2",
  "226": "thai-league-2",
  "213": "thai-fa-cup",
  "230": "thai-fa-cup",
  "214": "thai-league-cup",
  "231": "thai-league-cup",
};

function record(value: unknown): value is Record<string, unknown> {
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

function teamSlug(value: unknown) {
  if (typeof value !== "string" || /[\u0e00-\u0e7f]/.test(value)) return "";
  const name = slug(value);
  return teamAliases.get(name) ?? name;
}

function sameOrganizerTeam(name: string, english: unknown, thai: unknown) {
  return (
    (typeof thai === "string" &&
      name.trim() !== "" &&
      name.trim() === thai.trim()) ||
    (!!teamSlug(name) && teamSlug(name) === teamSlug(english))
  );
}

function count(value: unknown) {
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0
    ? n
    : undefined;
}

function requestFailure(
  signal: AbortSignal,
  reason: "network-error" | "invalid-json",
): JsonRead {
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

async function fetchJson(url: URL, signal: AbortSignal): Promise<JsonRead> {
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
    return { data: await response.json() };
  } catch {
    return requestFailure(signal, "invalid-json");
  }
}

async function readJson(
  url: URL,
  signal: AbortSignal,
  stage: ProviderDiagnostic["stage"],
  diagnostics?: ProviderDiagnostic[],
) {
  const batch = requests.get(signal) ?? new Map<string, Promise<JsonRead>>();
  requests.set(signal, batch);
  let pending = batch.get(url.href);
  if (!pending) {
    pending = fetchJson(url, signal);
    batch.set(url.href, pending);
  }
  const result = await pending;
  if (result.failure) diagnostics?.push({ stage, ...result.failure });
  return result;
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

function isSportScoreFixture(
  row: unknown,
  fixture: ProviderFixture,
): row is Record<string, unknown> {
  const name = slug(fixture.competition)
    .replace(/(?:^20\d{2}(?:-\d{2,4})?-|-20\d{2}(?:-\d{2,4})?$)/g, "")
    .replace(/^\d+(?:st|nd|rd|th)-(?=king-s-cup$)/, "");
  const competition =
    tournamentNames[fixture.organizerTournamentId ?? ""] ??
    competitionAliases[name] ??
    name;
  return (
    record(row) &&
    !!competition &&
    slug(row.competition) === competition &&
    !!teamSlug(fixture.homeName) &&
    teamSlug(fixture.homeName) === teamSlug(row.home) &&
    !!teamSlug(fixture.awayName) &&
    teamSlug(fixture.awayName) === teamSlug(row.away) &&
    typeof row.time === "string" &&
    Date.parse(row.time) === Date.parse(fixture.kickoffAt ?? "")
  );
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
      awayPens === undefined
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
    };
  }
  if (
    phase === "finished" &&
    home + away > 0 &&
    row.competition !== "Thai League 1"
  ) {
    const lastGoal = incidents.findLast((event) => event.is_goal === true);
    if (
      count(lastGoal?.home_score) !== home ||
      count(lastGoal?.away_score) !== away
    ) {
      diagnostics?.push({ stage: "match", reason: "invalid-score" });
      return null;
    }
  }
  return {
    source: "sportscore",
    phase,
    home,
    away,
    observedAt,
    minute: count(row.live_minute),
  };
}

async function discoverMatch(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<string | null> {
  if ((nextDiscovery.get(fixture) ?? 0) > Date.now()) {
    diagnostics?.push({ stage: "team-lookup", reason: "discovery-backoff" });
    return null;
  }
  const teams = [teamSlug(fixture.homeName), teamSlug(fixture.awayName)];
  if (teams.some((name) => !name)) {
    diagnostics?.push({
      stage: "team-lookup",
      reason: "missing-team-identity",
    });
    return null;
  }
  for (const team of new Set(teams)) {
    const { data, failure, stopDiscovery } = await readJson(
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
    if (matches.length > 1) {
      diagnostics?.push({ stage: "team-lookup", reason: "ambiguous-match" });
      return null;
    }
    const row = matches[0];
    if (!record(row)) {
      diagnostics?.push({ stage: "team-lookup", reason: "match-not-found" });
      continue;
    }
    // Only extract the ID. Never fetch a URL supplied by a remote feed.
    const id =
      typeof row.url === "string"
        ? /^\/football\/match\/[a-z0-9-]+\/([a-z0-9]+)\/$/.exec(row.url)?.[1]
        : undefined;
    if (!id) {
      diagnostics?.push({ stage: "team-lookup", reason: "invalid-payload" });
      continue;
    }
    matchIds.set(fixture, id);
    return id;
  }
  if (!signal.aborted) nextDiscovery.set(fixture, Date.now() + 60_000);
  return null;
}

export async function readSportScore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<ScoreObservation | null> {
  const matchId =
    matchIds.get(fixture) ??
    (await discoverMatch(fixture, signal, diagnostics));
  if (!matchId) return null;
  const { data, failure } = await readJson(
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
    diagnostics?.push({ stage: "match", reason: "match-mismatch" });
    return null;
  }
  return sportObservation(data.match, data.updated, diagnostics);
}

export async function readThaiLeague(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<ScoreObservation | null> {
  const id = fixture.organizerMatchId;
  if (!id || !/^[1-9]\d*$/.test(id)) {
    diagnostics?.push({ stage: "match", reason: "missing-match-id" });
    return null;
  }
  const { data: row, failure } = await readJson(
    new URL(id + "/", organizer),
    signal,
    "match",
    diagnostics,
  );
  if (failure) return null;
  if (!record(row)) {
    diagnostics?.push({ stage: "match", reason: "invalid-payload" });
    return null;
  }
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (
    String(row.id) !== id ||
    row.is_cancel !== false ||
    !sameOrganizerTeam(
      fixture.homeName,
      row.home_team_name_en,
      row.home_team_name,
    ) ||
    !sameOrganizerTeam(
      fixture.awayName,
      row.away_team_name_en,
      row.away_team_name,
    ) ||
    (fixture.organizerTournamentId &&
      String(row.tournament_id) !== fixture.organizerTournamentId) ||
    typeof row.start_time !== "string" ||
    typeof row.start_date !== "string" ||
    Date.parse(row.start_date + "T" + row.start_time + "+07:00") !== kickoff ||
    kickoff > Date.now()
  ) {
    diagnostics?.push({ stage: "match", reason: "match-mismatch" });
    return null;
  }
  const home = count(row.home_goal_count);
  const away = count(row.away_goal_count);
  if (home === undefined || away === undefined) {
    diagnostics?.push({ stage: "match", reason: "invalid-score" });
    return null;
  }
  const observedAt = Date.now();
  const homePens = count(row.home_penalty_goal_count);
  const awayPens = count(row.away_penalty_goal_count);
  const shootout =
    homePens !== undefined && awayPens !== undefined && homePens + awayPens > 0;
  if (row.match_status === 2) {
    return {
      source: "thai-league",
      phase: "finished",
      home,
      away,
      observedAt,
      ...(shootout && { homePens, awayPens }),
    };
  }
  // Prematch records carry 0–0. An unclassified score can corroborate goals,
  // but only a separate provider with an explicit playing phase can establish LIVE.
  if (row.match_status === 1 && (home + away > 0 || shootout)) {
    return {
      source: "thai-league",
      phase: shootout ? "penalties" : "live",
      scoreOnly: true,
      ...(shootout && { homePens, awayPens }),
      home,
      away,
      observedAt,
    };
  }
  diagnostics?.push({ stage: "match", reason: "no-playing-phase" });
  return null;
}
