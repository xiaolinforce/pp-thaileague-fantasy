import type { LiveMatchEvent, ScoreObservation } from "./model";
import type { InspectProviderMatch } from "./inspection-evidence";
import {
  competitionSlug,
  count,
  readText,
  record,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";
import {
  matchPublishedTeams,
  matchesPublishedTeamSide,
  normalizeLiveTeamName,
} from "./team-identity";
import type { LiveProvider } from "./sources";

// Full score reading works only for Thai League 1. The caller must
// obtain permission for automated access before enabling either reader.
const fotMobLeague = "https://www.fotmob.com/leagues/8984/overview/thai-league";
const fotMobCup = "https://www.fotmob.com/leagues/11024/overview/league-cup";
const fotMobOrigin = "https://www.fotmob.com";
const fotMobFixturePages = new Map<
  string,
  { path: string; calendarYear?: true }
>([
  ["thai-league-2", { path: "/leagues/9498/matches/thai-league-2" }],
  ["thai-league-cup", { path: "/leagues/11024/matches/league-cup" }],
  ["thai-fa-cup", { path: "/leagues/11023/matches/fa-cup" }],
  [
    "asean-club-championship-shopee-cup",
    { path: "/leagues/11012/matches/asean-club-championship" },
  ],
  [
    "afc-champions-league-elite",
    { path: "/leagues/525/matches/afc-champions-league-elite" },
  ],
  [
    "afc-champions-league-two",
    { path: "/leagues/9469/matches/afc-champions-league-two" },
  ],
  [
    "thai-king-s-cup",
    { path: "/leagues/11038/matches/kings-cup", calendarYear: true },
  ],
  [
    "friendlies",
    { path: "/leagues/114/matches/friendlies", calendarYear: true },
  ],
  [
    "international-friendly",
    { path: "/leagues/114/matches/friendlies", calendarYear: true },
  ],
  [
    "asean-championship",
    { path: "/leagues/9265/matches/asean-championship", calendarYear: true },
  ],
]);
const vistaOrigin = "https://www.soccervista.com";
const vistaLeague = vistaOrigin + "/thailand/thai-league-1/hOlyBdW0/";

const fotMobMatchPaths = new WeakMap<
  ProviderFixture,
  { id: string; path: string }
>();

function matches(
  fixture: ProviderFixture,
  home: unknown,
  away: unknown,
  kickoff: unknown,
  provider: LiveProvider = "fotmob",
  homeId?: unknown,
  awayId?: unknown,
) {
  return (
    matchPublishedTeams(
      fixture,
      provider,
      { name: home, id: homeId },
      { name: away, id: awayId },
    ) && matchesKickoff(fixture, kickoff)
  );
}

function matchesKickoff(fixture: ProviderFixture, kickoff: unknown) {
  return (
    typeof kickoff === "string" &&
    /(?:Z|[+-]\d{2}:?\d{2})$/.test(kickoff) &&
    Date.parse(kickoff) === Date.parse(fixture.kickoffAt ?? "")
  );
}

function reject(
  diagnostics: ProviderDiagnostic[] | undefined,
  reason: ProviderDiagnostic["reason"],
) {
  diagnostics?.push({ stage: "match", reason });
  return null;
}

// Read JSON literals only. Never attach external markup or run page scripts.
function* pageData(html: string, attribute: RegExp) {
  for (const [, attrs, body] of html.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
  )) {
    if (!attribute.test(attrs)) continue;
    try {
      yield JSON.parse(body) as unknown;
    } catch {
      // One malformed structured-data block need not invalidate another.
    }
  }
}

function fotMobProps(html: string) {
  const [data] = pageData(html, /\bid=["']__NEXT_DATA__["']/i);
  return record(data) && record(data.props) ? data.props.pageProps : null;
}

function fotMobGames(html: string) {
  const props = fotMobProps(html);
  const fixtures = record(props) && props.fixtures;
  return record(fixtures) && Array.isArray(fixtures.allMatches)
    ? (fixtures.allMatches as unknown[])
    : null;
}

async function fotMobDiscoveryGames(
  fixture: ProviderFixture,
  competition: string,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
) {
  const kickoff = new Date(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff.getTime()))
    return reject(diagnostics, "search-unavailable");
  const page = fotMobFixturePages.get(competition);
  if (page) {
    const year = kickoff.getUTCFullYear();
    const start = year - Number(kickoff.getUTCMonth() < 6);
    const season = page.calendarYear ? String(year) : `${start}-${start + 1}`;
    const url = new URL(page.path, fotMobOrigin);
    url.searchParams.set("season", season);
    const html = await readText(url, signal, diagnostics);
    if (html === null) return null;
    const props = fotMobProps(html);
    const details = record(props) && props.details;
    if (
      record(details) &&
      typeof details.selectedSeason === "string" &&
      details.selectedSeason.replace("/", "-") !== season
    )
      return reject(diagnostics, "search-unavailable");
    const games = fotMobGames(html);
    return games
      ? { games, competitionScoped: true }
      : reject(diagnostics, "invalid-payload");
  }

  // A saved numeric team identity also gives access to an all-competition
  // schedule when a provider league page has not been configured.
  const identity = [
    ...(fixture.teamAliases?.home ?? []),
    ...(fixture.teamAliases?.away ?? []),
  ].find(
    ({ provider, providerTeamId }) =>
      provider === "fotmob" && /^[1-9]\d{0,11}$/.test(providerTeamId ?? ""),
  );
  if (identity?.providerTeamId) {
    const id = identity.providerTeamId;
    const slug = normalizeLiveTeamName("fotmob", identity.name);
    if (!slug) return reject(diagnostics, "search-unavailable");
    const html = await readText(
      new URL(`/teams/${id}/fixtures/${slug}`, fotMobOrigin),
      signal,
      diagnostics,
    );
    if (html === null) return null;
    const props = fotMobProps(html);
    const team =
      record(props) && record(props.fallback) && props.fallback[`team-${id}`];
    const fixtures =
      record(team) && record(team.fixtures) && team.fixtures.allFixtures;
    if (record(fixtures) && Array.isArray(fixtures.fixtures))
      return {
        games: fixtures.fixtures as unknown[],
        competitionScoped: false,
      };
    return reject(diagnostics, "invalid-payload");
  }
  return reject(diagnostics, "search-unavailable");
}

export async function readFotMobEvents(
  fixture: ProviderFixture,
  signal: AbortSignal,
): Promise<readonly LiveMatchEvent[] | null> {
  const competition = competitionSlug(fixture);
  const cup = competition === "thai-league-cup";
  if (!cup && competition !== "thai-league-1") return null;
  const leagueUrl = new URL(cup ? fotMobCup : fotMobLeague);
  let match = fotMobMatchPaths.get(fixture);
  if (!match) {
    const listing = await readText(leagueUrl, signal);
    if (listing === null) return null;
    const fixtures = (fotMobGames(listing) ?? []).filter(
      (row) =>
        record(row) &&
        record(row.home) &&
        record(row.away) &&
        record(row.status) &&
        matches(
          fixture,
          row.home.name,
          row.away.name,
          row.status.utcTime,
          "fotmob",
          row.home.id,
          row.away.id,
        ),
    );
    const [row] = fixtures;
    if (
      fixtures.length !== 1 ||
      !record(row) ||
      typeof row.pageUrl !== "string"
    )
      return null;
    const path = /^(\/matches\/[a-z0-9-]+\/[a-z0-9]+)#([1-9]\d{0,11})$/i.exec(
      row.pageUrl,
    );
    if (!path || String(row.id) !== path[2]) return null;
    match = { id: path[2], path: path[1] };
  }
  const detail = await readText(new URL(match.path, leagueUrl), signal);
  if (detail === null) return null;
  const props = fotMobProps(detail);
  const general = record(props) && props.general;
  const leagueId = cup ? 11024 : 8984;
  if (
    !record(general) ||
    String(general.matchId) !== match.id ||
    general.leagueId !== leagueId ||
    general.started !== true ||
    !record(general.homeTeam) ||
    !record(general.awayTeam) ||
    !matches(
      fixture,
      general.homeTeam.name,
      general.awayTeam.name,
      general.matchTimeUTCDate,
      "fotmob",
      general.homeTeam.id,
      general.awayTeam.id,
    )
  ) {
    fotMobMatchPaths.delete(fixture);
    return null;
  }
  fotMobMatchPaths.set(fixture, match);
  const content = record(props) && props.content;
  const matchFacts = record(content) && content.matchFacts;
  const timeline = record(matchFacts) && matchFacts.events;
  if (!record(timeline) || !Array.isArray(timeline.events)) return null;

  const events = new Map<string, LiveMatchEvent>();
  for (const row of timeline.events) {
    if (
      !record(row) ||
      typeof row.isHome !== "boolean" ||
      row.isPenaltyShootoutEvent === true
    )
      continue;
    const kind =
      row.type === "Goal"
        ? "goal"
        : row.type === "Card"
          ? fotMobCardKind.get(row.card)
          : undefined;
    if (!kind) continue;
    const time = count(row.time);
    const stoppage = count(row.overloadTime);
    if (time === undefined || time > 120 || (stoppage ?? 0) > 30) continue;
    const minute = stoppage ? `${time}+${stoppage}` : String(time);
    const player =
      record(row.player) && typeof row.player.name === "string"
        ? row.player.name.trim()
        : "";
    if (player.length > 120 || /[<>\p{Cc}]/u.test(player)) continue;
    const team = row.isHome ? "home" : "away";
    const id = [
      "fotmob",
      match.id,
      kind,
      team,
      minute,
      count(row.playerId) ?? player,
    ].join(":");
    const detail =
      row.ownGoal === true
        ? "own-goal"
        : row.goalDescriptionKey === "penalty"
          ? "penalty"
          : row.card === "YellowRed"
            ? "second-yellow"
            : undefined;
    events.set(id, { id, kind, team, minute, player, detail });
  }
  return [...events.values()];
}

const fotMobCardKind = new Map<unknown, LiveMatchEvent["kind"]>([
  ["Yellow", "yellow-card"],
  ["Red", "red-card"],
  ["YellowRed", "red-card"],
]);

function scoreFromClock(
  source: "fotmob" | "soccervista",
  home: unknown,
  away: unknown,
  clock: string,
  diagnostics?: ProviderDiagnostic[],
): ScoreObservation | null {
  const homeScore = count(home);
  const awayScore = count(away);
  if (homeScore === undefined || awayScore === undefined)
    return reject(diagnostics, "invalid-score");
  const score = {
    source,
    home: homeScore,
    away: awayScore,
    observedAt: Date.now(),
  };
  if (clock === "FT") return { ...score, phase: "finished" };
  if (clock === "HT") return { ...score, phase: "halftime" };
  const value = /^(\d{1,2})(\+\d{1,2})?['’′]$/.exec(clock);
  if (!value) return reject(diagnostics, "no-playing-phase");
  const minute = Number(value[1]);
  if (minute > 90 || (value[2] && minute !== 45 && minute !== 90))
    return reject(diagnostics, "no-playing-phase");
  return {
    ...score,
    phase: minute > 45 ? "second-half" : "live",
    ...(value[2] ? { stoppageMinute: value[1] + value[2] } : { minute }),
  };
}

export async function readFotMob(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const competition = competitionSlug(fixture);
  const supportsScore = competition === "thai-league-1";
  if (!supportsScore && !inspect) return null;
  let games: unknown[];
  let competitionScoped = true;
  if (supportsScore) {
    const html = await readText(new URL(fotMobLeague), signal, diagnostics);
    if (html === null) return null;
    const listing = fotMobGames(html);
    if (!listing) return reject(diagnostics, "invalid-payload");
    games = listing;
  } else {
    const listing = await fotMobDiscoveryGames(
      fixture,
      competition,
      signal,
      diagnostics,
    );
    if (!listing) return null;
    ({ games, competitionScoped } = listing);
  }
  const found = [];
  for (const row of games) {
    if (!record(row)) continue;
    const { home, away, status } = row;
    if (
      !record(home) ||
      !record(away) ||
      !record(status) ||
      !matchesKickoff(fixture, status.utcTime)
    )
      continue;
    const teams = [
      { name: home.name, id: home.id },
      { name: away.name, id: away.id },
    ] as const;
    const match = matchPublishedTeams(fixture, "fotmob", ...teams);
    if (
      inspect &&
      typeof home.name === "string" &&
      typeof away.name === "string"
    ) {
      const corroborated =
        competitionScoped ||
        (record(row.tournament) &&
          typeof row.tournament.name === "string" &&
          competitionSlug({
            ...fixture,
            organizerTournamentId: null,
            competition: row.tournament.name,
          }) === competition);
      if (
        match ||
        (corroborated &&
          matchesPublishedTeamSide(fixture, "fotmob", "home", ...teams) !==
            matchesPublishedTeamSide(fixture, "fotmob", "away", ...teams))
      )
        inspect({
          home: home.name,
          away: away.name,
          kickoffAt: Date.parse(fixture.kickoffAt ?? ""),
          homeId:
            typeof home.id === "number" || typeof home.id === "string"
              ? String(home.id)
              : undefined,
          awayId:
            typeof away.id === "number" || typeof away.id === "string"
              ? String(away.id)
              : undefined,
          status:
            status.cancelled === true
              ? "cancelled"
              : status.cancelled === false && status.started === false
                ? "scheduled"
                : undefined,
          ...(match ? {} : { teamMismatch: true }),
        });
    }
    if (match) found.push({ home, away, status });
  }
  if (found.length !== 1)
    return reject(
      diagnostics,
      found.length ? "ambiguous-match" : "match-not-found",
    );
  if (!supportsScore) return reject(diagnostics, "unsupported-competition");
  const { home, away, status } = found[0];
  if (status.cancelled !== false || status.started !== true)
    return reject(diagnostics, "no-playing-phase");
  // The league listing can put both scores in status instead of the team objects.
  const tally =
    typeof status.scoreStr === "string"
      ? /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(status.scoreStr)
      : null;
  const useTally = home.score === undefined && away.score === undefined;
  const homeScore = useTally ? tally?.[1] : home.score;
  const awayScore = useTally ? tally?.[2] : away.score;
  if (
    tally &&
    (count(homeScore) !== Number(tally[1]) ||
      count(awayScore) !== Number(tally[2]))
  )
    return reject(diagnostics, "invalid-score");
  if (status.finished === true && !status.ongoing)
    return scoreFromClock("fotmob", homeScore, awayScore, "FT", diagnostics);
  if (
    status.finished !== false ||
    status.ongoing !== true ||
    !record(status.liveTime)
  )
    return reject(diagnostics, "no-playing-phase");
  const { short, long, basePeriod } = status.liveTime;
  let clock =
    typeof short === "string" ? short.replace(/[\u200e\u200f]/g, "") : "";
  if (clock === "FT") return reject(diagnostics, "no-playing-phase");
  if (useTally) {
    // This listing can be cached for an hour. A paused HT clock cannot
    // establish freshness, so leave that phase to the next enabled source.
    if (
      clock === "HT" ||
      (basePeriod !== 45 && basePeriod !== 90) ||
      !record(status.halfs) ||
      !!status.halfs.secondHalfStarted !== (basePeriod === 90) ||
      !freshFotMobClock(fixture.kickoffAt, status.halfs, basePeriod, long)
    )
      return reject(diagnostics, "no-playing-phase");
    // FotMob can show a running 47' or 97' during regulation stoppage time.
    const minute = Number(/^(\d{1,3})['’′]$/.exec(clock)?.[1]);
    if (minute > basePeriod && minute <= basePeriod + 30)
      clock = basePeriod + "+" + (minute - basePeriod) + "′";
  }
  return scoreFromClock("fotmob", homeScore, awayScore, clock, diagnostics);
}

function fotMobLocalTimestamp(value: unknown) {
  const parts =
    typeof value === "string" &&
    /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2}:\d{2})$/.exec(value);
  if (!parts) return NaN;
  const iso =
    [parts[3], parts[2], parts[1]].join("-") + "T" + parts[4] + ".000Z";
  const time = Date.parse(iso);
  return Number.isFinite(time) && new Date(time).toISOString() === iso
    ? time
    : NaN;
}

function freshFotMobClock(
  kickoffAt: string | null,
  halfs: Record<string, unknown>,
  basePeriod: 45 | 90 | 105 | 120,
  long: unknown,
) {
  const elapsed =
    typeof long === "string" && /^(\d{1,3}):([0-5]\d)$/.exec(long);
  if (!elapsed) return false;
  const kickoff = Date.parse(kickoffAt ?? "");
  const first = fotMobLocalTimestamp(halfs.firstHalfStarted);
  const offsetHours = Math.round((first - kickoff) / 3_600_000);
  if (
    !Number.isFinite(offsetHours) ||
    Math.abs(offsetHours) > 14 ||
    Math.abs(first - kickoff - offsetHours * 3_600_000) > 300_000
  )
    return false;

  // FotMob's period anchors have no zone. The first-half anchor establishes
  // their offset. Use the native long clock only to check the report's age.
  const starts = {
    45: halfs.firstHalfStarted,
    90: halfs.secondHalfStarted,
    105: halfs.firstExtraHalfStarted,
    120: halfs.secondExtraHalfStarted,
  };
  const start = fotMobLocalTimestamp(starts[basePeriod]);
  const duration = basePeriod <= 90 ? 45 : 15;
  const played =
    (Number(elapsed[1]) - basePeriod + duration) * 60 + Number(elapsed[2]);
  if (!Number.isFinite(start) || played < 0 || played > (duration + 30) * 60)
    return false;
  const age = Date.now() - (start - offsetHours * 3_600_000 + played * 1000);
  return age >= -5000 && age <= 120_000;
}

export async function readFotMobCupClock(
  fixture: ProviderFixture,
  score: { home: number; away: number },
  signal: AbortSignal,
): Promise<{ minute?: number; stoppageMinute?: string } | null> {
  if (competitionSlug(fixture) !== "thai-league-cup") return null;
  const html = await readText(new URL(fotMobCup), signal);
  if (html === null) return null;
  const found = (fotMobGames(html) ?? []).filter(
    (row) =>
      record(row) &&
      record(row.home) &&
      record(row.away) &&
      record(row.status) &&
      matches(
        fixture,
        row.home.name,
        row.away.name,
        row.status.utcTime,
        "fotmob",
        row.home.id,
        row.away.id,
      ),
  );
  if (found.length !== 1 || !record(found[0]) || !record(found[0].status))
    return null;
  const { status } = found[0];
  const scoreline =
    typeof status.scoreStr === "string" &&
    /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(status.scoreStr);
  if (
    !scoreline ||
    Number(scoreline[1]) !== score.home ||
    Number(scoreline[2]) !== score.away ||
    status.started !== true ||
    status.cancelled !== false ||
    status.finished !== false ||
    status.ongoing !== true ||
    !record(status.halfs) ||
    !status.halfs.firstExtraHalfStarted ||
    status.halfs.gameEnded ||
    !record(status.liveTime) ||
    status.liveTime.penalties != null
  )
    return null;
  const { basePeriod, short, long } = status.liveTime;
  if (
    (basePeriod !== 105 && basePeriod !== 120) ||
    !!status.halfs.secondExtraHalfStarted !== (basePeriod === 120) ||
    typeof short !== "string" ||
    !freshFotMobClock(fixture.kickoffAt, status.halfs, basePeriod, long)
  )
    return null;
  const clock = /^(\d{2,3})(?:\+(\d{1,2}))?['’′]$/.exec(
    short.replace(/[\u200e\u200f]/g, ""),
  );
  if (!clock) return null;
  const minute = Number(clock[1]);
  if (clock[2]) {
    const addedTime = Number(clock[2]);
    return minute === basePeriod && addedTime >= 1 && addedTime <= 30
      ? { stoppageMinute: minute + "+" + addedTime }
      : null;
  }
  return minute > basePeriod - 15 && minute <= basePeriod ? { minute } : null;
}

function vistaEvents(html: string, fixture: ProviderFixture) {
  const urls = new Map<
    string,
    { home: unknown; away: unknown; status: unknown }
  >();
  const pending = [...pageData(html, /\btype=["']application\/ld\+json["']/i)];
  while (pending.length) {
    const row = pending.pop();
    if (Array.isArray(row)) {
      for (const item of row) pending.push(item);
      continue;
    }
    if (!record(row)) continue;
    pending.push(row["@graph"], row.itemListElement, row.item);
    const type = row["@type"];
    const sportsEvent = Array.isArray(type)
      ? type.includes("SportsEvent")
      : type === "SportsEvent";
    if (!sportsEvent || typeof row.url !== "string") continue;
    const names = typeof row.name === "string" ? row.name.split(" vs ") : [];
    const home = record(row.homeTeam) ? row.homeTeam.name : names[0];
    const away = record(row.awayTeam) ? row.awayTeam.name : names[1];
    // SoccerVista uses UTC without a suffix, omitting seconds on detail pages.
    const kickoff =
      typeof row.startDate === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(row.startDate)
        ? row.startDate + "Z"
        : row.startDate;
    if (!matches(fixture, home, away, kickoff, "soccervista")) continue;
    const path =
      /^https:\/\/www\.soccervista\.com(\/event\/[a-z0-9-]+\/[a-zA-Z0-9]+\/)$/.exec(
        row.url,
      )?.[1];
    if (path) urls.set(path, { home, away, status: row.eventStatus });
  }
  return urls;
}

export async function readSoccerVista(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const supportsScore = competitionSlug(fixture) === "thai-league-1";
  if (!supportsScore && !inspect) return null;
  const league = await readText(
    new URL(supportsScore ? vistaLeague : vistaOrigin),
    signal,
    diagnostics,
  );
  if (league === null) return null;
  // The general front page has no verified date scope. An exact event can
  // still corroborate presence, while an empty page cannot prove absence.
  const paths = vistaEvents(league, fixture);
  if (paths.size !== 1)
    return reject(
      diagnostics,
      paths.size
        ? "ambiguous-match"
        : supportsScore
          ? "match-not-found"
          : "search-unavailable",
    );
  const [path] = paths.keys();
  const html = await readText(new URL(path, vistaOrigin), signal, diagnostics);
  if (html === null) return null;
  const details = vistaEvents(html, fixture);
  const detail = details.get(path);
  if (details.size !== 1 || !detail)
    return reject(diagnostics, "match-mismatch");
  if (
    inspect &&
    typeof detail.home === "string" &&
    typeof detail.away === "string"
  ) {
    const rawStatus =
      typeof detail.status === "string"
        ? detail.status.split("/").at(-1)
        : null;
    const status =
      rawStatus === "EventScheduled"
        ? "scheduled"
        : rawStatus === "EventPostponed"
          ? "postponed"
          : rawStatus === "EventCancelled"
            ? "cancelled"
            : undefined;
    inspect({
      home: detail.home,
      away: detail.away,
      kickoffAt: Date.parse(fixture.kickoffAt ?? ""),
      status,
    });
  }
  if (!supportsScore) return reject(diagnostics, "unsupported-competition");
  const text = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]+>|&nbsp;/gi, " ")
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/\s+/g, " ");
  // Restrict the score to the match header. Results further down include H2H.
  const header =
    /\bHome Thai League 1 (.{1,80}?) vs (.{1,80}?) [A-Z]{3} , (\d+):(\d+) (\S+)/.exec(
      text,
    );
  if (
    !header ||
    !matchPublishedTeams(
      fixture,
      "soccervista",
      { name: header[1] },
      { name: header[2] },
    )
  )
    return reject(diagnostics, "match-mismatch");
  return scoreFromClock(
    "soccervista",
    header[3],
    header[4],
    header[5],
    diagnostics,
  );
}
