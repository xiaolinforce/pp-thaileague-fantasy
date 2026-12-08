import type { ScoreObservation } from "./model";
import {
  competitionSlug,
  count,
  readText,
  record,
  teamSlug,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";

// Full score reading works only for Thai League 1. The caller must
// obtain permission for automated access before enabling either reader.
const fotMobLeague = "https://www.fotmob.com/leagues/8984/overview/thai-league";
const fotMobCup = "https://www.fotmob.com/leagues/11024/overview/league-cup";
const vistaOrigin = "https://www.soccervista.com";
const vistaLeague = vistaOrigin + "/thailand/thai-league-1/hOlyBdW0/";
const pageAliases = new Map([
  ["chiangrai-utd", "chiangrai-united"],
  ["ayutthaya-united-fc", "ayutthaya-united"],
  ["buriram-united-f-c", "buriram-united"],
  ["ratchaburi", "ratchaburi-fc"],
  ["uthai-thani", "uthai-thani-forest"],
]);
const fotMobCupAliases = new Map([
  ["bangkok-united", "true-bangkok-united"],
  ["phichit-united", "phichit-united-2025"],
]);

function club(name: unknown) {
  const slug = teamSlug(name);
  return pageAliases.get(slug) ?? slug;
}

function matches(
  fixture: ProviderFixture,
  home: unknown,
  away: unknown,
  kickoff: unknown,
  normalizeClub = club,
) {
  return (
    !!normalizeClub(home) &&
    !!normalizeClub(away) &&
    normalizeClub(home) === normalizeClub(fixture.homeName) &&
    normalizeClub(away) === normalizeClub(fixture.awayName) &&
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

function fotMobGames(html: string) {
  const [data] = pageData(html, /\bid=["']__NEXT_DATA__["']/i);
  const props = record(data) && record(data.props) && data.props.pageProps;
  const fixtures = record(props) && props.fixtures;
  return record(fixtures) && Array.isArray(fixtures.allMatches)
    ? (fixtures.allMatches as unknown[])
    : null;
}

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
): Promise<ScoreObservation | null> {
  if (competitionSlug(fixture) !== "thai-league-1") return null;
  const html = await readText(new URL(fotMobLeague), signal, diagnostics);
  if (html === null) return null;
  const games = fotMobGames(html);
  if (!games) return reject(diagnostics, "invalid-payload");
  const found = [];
  for (const row of games) {
    if (!record(row)) continue;
    const { home, away, status } = row;
    if (
      record(home) &&
      record(away) &&
      record(status) &&
      matches(fixture, home.name, away.name, status.utcTime)
    )
      found.push({ home, away, status });
  }
  if (found.length !== 1)
    return reject(
      diagnostics,
      found.length ? "ambiguous-match" : "match-not-found",
    );
  const { home, away, status } = found[0];
  if (status.cancelled !== false || status.started !== true)
    return reject(diagnostics, "no-playing-phase");
  if (status.finished === true && !status.ongoing)
    return scoreFromClock("fotmob", home.score, away.score, "FT", diagnostics);
  if (
    status.finished !== false ||
    status.ongoing !== true ||
    !record(status.liveTime)
  )
    return reject(diagnostics, "no-playing-phase");
  const raw = status.liveTime.short;
  const clock =
    typeof raw === "string" ? raw.replace(/[\u200e\u200f]/g, "") : "";
  if (clock === "FT") return reject(diagnostics, "no-playing-phase");
  return scoreFromClock("fotmob", home.score, away.score, clock, diagnostics);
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
  basePeriod: 105 | 120,
  long: unknown,
) {
  const elapsed =
    typeof long === "string" && /^(\d{2,3}):([0-5]\d)$/.exec(long);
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
  const start = fotMobLocalTimestamp(
    basePeriod === 105
      ? halfs.firstExtraHalfStarted
      : halfs.secondExtraHalfStarted,
  );
  const played =
    (Number(elapsed[1]) - basePeriod + 15) * 60 + Number(elapsed[2]);
  if (!Number.isFinite(start) || played < 0 || played > 45 * 60) return false;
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
  const cupClub = (name: unknown) => {
    const slug = club(name);
    return fotMobCupAliases.get(slug) ?? slug;
  };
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
        cupClub,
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
  const urls = new Set<string>();
  const pending = [...pageData(html, /\btype=["']application\/ld\+json["']/i)];
  while (pending.length) {
    const row = pending.pop();
    if (Array.isArray(row)) {
      for (const item of row) pending.push(item);
      continue;
    }
    if (!record(row)) continue;
    pending.push(row["@graph"], row.itemListElement, row.item);
    if (row["@type"] !== "SportsEvent" || typeof row.url !== "string") continue;
    const names = typeof row.name === "string" ? row.name.split(" vs ") : [];
    const home = record(row.homeTeam) ? row.homeTeam.name : names[0];
    const away = record(row.awayTeam) ? row.awayTeam.name : names[1];
    if (!matches(fixture, home, away, row.startDate)) continue;
    const path =
      /^https:\/\/www\.soccervista\.com(\/event\/[a-z0-9-]+\/[a-zA-Z0-9]+\/)$/.exec(
        row.url,
      )?.[1];
    if (path) urls.add(path);
  }
  return urls;
}

export async function readSoccerVista(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<ScoreObservation | null> {
  if (competitionSlug(fixture) !== "thai-league-1") return null;
  const league = await readText(new URL(vistaLeague), signal, diagnostics);
  if (league === null) return null;
  const paths = vistaEvents(league, fixture);
  if (paths.size !== 1)
    return reject(
      diagnostics,
      paths.size ? "ambiguous-match" : "match-not-found",
    );
  const [path] = paths;
  const html = await readText(new URL(path, vistaOrigin), signal, diagnostics);
  if (html === null) return null;
  const details = vistaEvents(html, fixture);
  if (details.size !== 1 || !details.has(path))
    return reject(diagnostics, "match-mismatch");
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
    club(header[1]) !== club(fixture.homeName) ||
    club(header[2]) !== club(fixture.awayName)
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
