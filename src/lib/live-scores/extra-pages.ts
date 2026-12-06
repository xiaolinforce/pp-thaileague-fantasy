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

// These page formats were observed only for Thai League 1. The caller must
// obtain permission for automated access before enabling either reader.
const fotMobLeague = "https://www.fotmob.com/leagues/8984/overview/thai-league";
const vistaOrigin = "https://www.soccervista.com";
const vistaLeague = vistaOrigin + "/thailand/thai-league-1/hOlyBdW0/";
const pageAliases = new Map([
  ["chiangrai-utd", "chiangrai-united"],
  ["ayutthaya-united-fc", "ayutthaya-united"],
  ["buriram-united-f-c", "buriram-united"],
  ["ratchaburi", "ratchaburi-fc"],
  ["uthai-thani", "uthai-thani-forest"],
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
) {
  return (
    !!club(home) &&
    !!club(away) &&
    club(home) === club(fixture.homeName) &&
    club(away) === club(fixture.awayName) &&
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
  const [data] = pageData(html, /\bid=["']__NEXT_DATA__["']/i);
  const props = record(data) && record(data.props) && data.props.pageProps;
  const fixtures = record(props) && props.fixtures;
  if (!record(fixtures) || !Array.isArray(fixtures.allMatches))
    return reject(diagnostics, "invalid-payload");
  const found = [];
  for (const row of fixtures.allMatches) {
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
