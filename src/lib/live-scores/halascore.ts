import {
  isLiveCandidate,
  LIVE_SCORE_TTL_MS,
  type LiveMatchEvent,
  type ScoreObservation,
} from "./model";
import type { InspectProviderMatch } from "./inspection-evidence";
import {
  competitionSlug,
  count,
  record,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";
import {
  matchPublishedTeams,
  matchesPublishedTeamSide,
  normalizeLiveTeamName,
} from "./team-identity";

const origin = "https://halascore.com";
const maximumPageBytes = 1024 * 1024;
const boards = new WeakMap<AbortSignal, Map<string, Promise<Page | null>>>();
type Page = { html: string; observedAt: number };

function miss(
  diagnostics: ProviderDiagnostic[] | undefined,
  reason: ProviderDiagnostic["reason"],
  httpStatus?: number,
) {
  diagnostics?.push({ stage: "match", reason, httpStatus });
  return null;
}

function sameTeams(fixture: ProviderFixture, home: unknown, away: unknown) {
  return matchPublishedTeams(
    fixture,
    "halascore",
    { name: home },
    { name: away },
  );
}

function plainText(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (_, digits: string) => {
      const point = /^x/i.test(digits)
        ? Number.parseInt(digits.slice(1), 16)
        : Number(digits);
      return point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function readPage(
  path: string,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<Page | null> {
  try {
    const response = await fetch(new URL(path, origin), {
      signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { Accept: "text/html" },
    });
    const now = Date.now();
    const observedAt = Date.parse(response.headers.get("date") ?? "");
    const stale =
      now - observedAt >= LIVE_SCORE_TTL_MS ||
      Number(response.headers.get("age")) * 1000 >= LIVE_SCORE_TTL_MS;
    const invalid =
      !response.headers.get("content-type")?.startsWith("text/html") ||
      Number(response.headers.get("content-length")) > maximumPageBytes ||
      !Number.isFinite(observedAt) ||
      observedAt > now;
    if (!response.ok || invalid || stale) {
      await response.body?.cancel();
      return !response.ok
        ? miss(diagnostics, "http-error", response.status)
        : miss(diagnostics, invalid ? "invalid-payload" : "stale-data");
    }
    const reader = response.body?.getReader();
    if (!reader) return miss(diagnostics, "invalid-payload");
    const decoder = new TextDecoder();
    let html = "";
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) return { html: html + decoder.decode(), observedAt };
      size += value.byteLength;
      if (size > maximumPageBytes) {
        await reader.cancel();
        return miss(diagnostics, "invalid-payload");
      }
      html += decoder.decode(value, { stream: true });
    }
  } catch {
    return miss(
      diagnostics,
      signal.aborted
        ? signal.reason?.name === "TimeoutError"
          ? "timeout"
          : "aborted"
        : "network-error",
    );
  }
}

function cupBoard(
  date: string,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
) {
  let requests = boards.get(signal);
  if (!requests) {
    requests = new Map();
    boards.set(signal, requests);
  }
  let request = requests.get(date);
  if (!request) {
    request = readPage("/en/matches/Thailand/" + date, signal, diagnostics);
    requests.set(date, request);
  }
  return request;
}

function cupMatchPath(
  html: string,
  fixture: ProviderFixture,
  inspect?: InspectProviderMatch,
  diagnostics?: ProviderDiagnostic[],
) {
  const segments = html.split(
    /<div class="league-block"[^>]*\bdata-competition-collapse-key="thailand-league-cup-\d{4}"[^>]*>/i,
  );
  if (segments.length !== 2)
    return miss(
      diagnostics,
      segments.length > 2 ? "ambiguous-match" : "match-not-found",
    );
  const table = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(segments[1])?.[1];
  if (!table) return miss(diagnostics, "invalid-payload");
  const paths = new Set<string>();
  const possible = new Map<
    string,
    { path: string; home: string; away: string }
  >();
  for (const [, attributes, cells] of table.matchAll(
    /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi,
  )) {
    if (!inspect && !/\bdata-match-live="true"/i.test(attributes)) continue;
    const path =
      /\bonclick="window\.open\('(\/en\/games\/[a-z0-9-]+-\d{5,12}\/)', '_blank'\)"/.exec(
        attributes,
      )?.[1];
    if (!path) continue;
    const names = [
      ...cells.matchAll(/<span class="team-name\s*">([^<]+)<\/span>/gi),
    ].map(([, name]) => plainText(name));
    if (names.length !== 2) continue;
    const [home, away] = names;
    if (sameTeams(fixture, home, away)) paths.add(path);
    else if (inspect && halaTeamCandidate(fixture, home, away))
      possible.set(JSON.stringify([path, home, away]), { path, home, away });
  }
  if (paths.size === 1) return { path: [...paths][0], listing: undefined };
  const [candidate] = possible.values();
  if (!paths.size && possible.size === 1 && candidate)
    return { path: candidate.path, listing: candidate };
  return miss(
    diagnostics,
    paths.size + possible.size > 1 ? "ambiguous-match" : "match-not-found",
  );
}

function halaTeamCandidate(
  fixture: ProviderFixture,
  home: unknown,
  away: unknown,
) {
  const teams = [{ name: home }, { name: away }] as const;
  return (
    matchesPublishedTeamSide(fixture, "halascore", "home", ...teams) ||
    matchesPublishedTeamSide(fixture, "halascore", "away", ...teams)
  );
}

function sportsEvent(html: string) {
  const events = [];
  for (const [, json] of html.matchAll(
    /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi,
  )) {
    try {
      const data: unknown = JSON.parse(json);
      if (record(data) && data["@type"] === "SportsEvent") events.push(data);
    } catch {
      // An unrelated structured-data block can be malformed.
    }
  }
  return events.length === 1 ? events[0] : null;
}

function matchEvents(html: string, path: string, home: number, away: number) {
  const section = /<section id="commentary"[^>]*>([\s\S]*?)<\/section>/i.exec(
    html,
  )?.[1];
  if (!section) return [];
  const parts = section.split(
    /<div class="event-container (home|away)-event">/g,
  );
  const events = new Map<string, LiveMatchEvent>();
  for (let i = 1; i + 1 < parts.length && i < 240; i += 2) {
    const team = parts[i] === "home" ? "home" : "away";
    const block = parts[i + 1];
    const clock = /<div class="event-time">([^<]+)<\/div>/i.exec(block)?.[1];
    const content = /<div class="event-content[^"]*">([\s\S]*)/i.exec(
      block,
    )?.[1];
    if (!clock || !content) continue;
    const minute = /^(\d{1,2}(?:\+\d{1,2})?)['’′]$/.exec(plainText(clock))?.[1];
    const type = /<\/i>\s*([^<]+)\s*</i.exec(content)?.[1].trim();
    if (!minute || Number(minute.split("+")[0]) > 90) continue;
    const kind =
      type === "Goal" || type === "Own Goal"
        ? "goal"
        : type === "Yellow Card"
          ? "yellow-card"
          : type === "Red Card" || type === "Second Yellow Card"
            ? "red-card"
            : null;
    if (!kind) continue;
    const badge = /<span class="badge bg-secondary">([^<]+)<\/span>/i
      .exec(content)?.[1]
      .trim();
    const detail =
      type === "Second Yellow Card"
        ? "second-yellow"
        : kind === "goal" && badge === "Penalty"
          ? "penalty"
          : kind === "goal" && (type === "Own Goal" || badge === "Own Goal")
            ? "own-goal"
            : undefined;
    const name = /<div>\s*(?:Scorer:\s*)?([^<]+)<\/div>/i.exec(content)?.[1];
    const player = name ? plainText(name) : "";
    if (player.length > 120 || /[<>\p{Cc}]/u.test(player)) continue;
    const id = ["halascore", path, team, minute, kind, player].join(":");
    events.set(id, { id, kind, detail, team, minute, player });
  }
  const list = [...events.values()];
  const goals = list.filter((event) => event.kind === "goal");
  return goals.filter((event) => event.team === "home").length > home ||
    goals.filter((event) => event.team === "away").length > away
    ? list.filter((event) => event.kind !== "goal")
    : list;
}

export async function readHalaScore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  if (competitionSlug(fixture) !== "thai-league-cup")
    return miss(inspect ? diagnostics : undefined, "unsupported-competition");
  if (!inspect && !isLiveCandidate(fixture, Date.now())) return null;
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff)) return miss(diagnostics, "match-mismatch");
  const date = new Date(kickoff + 7 * 3_600_000).toISOString().slice(0, 10);
  const board = await cupBoard(date, signal, diagnostics);
  if (!board) return null;
  const candidate = cupMatchPath(board.html, fixture, inspect, diagnostics);
  if (!candidate) return null;
  const { path, listing } = candidate;
  const page = await readPage(path, signal, diagnostics);
  if (!page || (!inspect && page.observedAt < kickoff)) return null;
  const entry = sportsEvent(page.html);
  if (
    !entry ||
    entry.sport !== "Football" ||
    !record(entry.organizer) ||
    entry.organizer.name !== "Thailand League Cup" ||
    !record(entry.homeTeam) ||
    !record(entry.awayTeam) ||
    typeof entry.startDate !== "string" ||
    !/(?:Z|[+-]\d{2}:\d{2})$/.test(entry.startDate) ||
    Date.parse(entry.startDate) !== kickoff ||
    !page.html.includes('<link rel="canonical" href="' + origin + path + '">')
  )
    return miss(diagnostics, "match-mismatch");
  const publishedHome = entry.homeTeam.name;
  const publishedAway = entry.awayTeam.name;
  const matchedTeams = sameTeams(fixture, publishedHome, publishedAway);
  if (
    inspect &&
    typeof publishedHome === "string" &&
    typeof publishedAway === "string"
  ) {
    if (!listing && matchedTeams)
      inspect({
        home: publishedHome,
        away: publishedAway,
        kickoffAt: kickoff,
        observedAt: page.observedAt,
      });
    else {
      let mismatch: { home: string; away: string } | undefined;
      if (listing) {
        const normalize = (name: string) =>
          normalizeLiveTeamName("halascore", name);
        if (
          matchedTeams ||
          (normalize(listing.home) === normalize(publishedHome) &&
            normalize(listing.away) === normalize(publishedAway))
        )
          mismatch = listing;
      } else if (halaTeamCandidate(fixture, publishedHome, publishedAway)) {
        mismatch = { home: publishedHome, away: publishedAway };
      }
      if (mismatch)
        inspect({
          home: mismatch.home,
          away: mismatch.away,
          kickoffAt: kickoff,
          observedAt: page.observedAt,
          teamMismatch: true,
        });
    }
  }
  if (listing || !matchedTeams) return miss(diagnostics, "match-mismatch");
  if (page.observedAt < kickoff) return miss(diagnostics, "no-playing-phase");
  const home = count(entry.homeTeamScore);
  const away = count(entry.awayTeamScore);
  const header = /<div class="match-header-center">([\s\S]*?)<article\b/i.exec(
    page.html,
  )?.[1];
  if (!header) return miss(diagnostics, "invalid-payload");
  const score =
    /<div class="match-header-scoreline(?: [^"]*)?">([\s\S]*?)<\/div>/i.exec(
      header,
    )?.[1];
  const status =
    /<div class="match-header-status match-header-status--live">([^<]+)<\/div>/i.exec(
      header,
    )?.[1];
  if (!status) return miss(diagnostics, "no-playing-phase");
  if (
    !score ||
    home === undefined ||
    away === undefined ||
    plainText(score) !== home + " - " + away
  )
    return miss(diagnostics, "invalid-score");
  const clock = plainText(status);
  const time = /^(\d{1,2})(?:\+(\d{1,2}))?['’′]$/.exec(clock);
  const minute = time ? Number(time[1]) : NaN;
  const added = time?.[2] === undefined ? undefined : Number(time[2]);
  const halftime = /^(?:HT|Half Time)$/i.test(clock);
  if (
    !halftime &&
    (!Number.isInteger(minute) ||
      minute < 1 ||
      minute > 90 ||
      (added !== undefined &&
        (added < 1 || added > 30 || (minute !== 45 && minute !== 90))))
  )
    return miss(diagnostics, "no-playing-phase");
  const events = matchEvents(page.html, path, home, away);
  return {
    source: "halascore",
    home,
    away,
    phase: halftime ? "halftime" : minute > 45 ? "second-half" : "live",
    observedAt: page.observedAt,
    ...(!halftime &&
      (added === undefined
        ? { minute }
        : { stoppageMinute: minute + "+" + added })),
    ...(events.length && { events, eventsSource: "halascore" }),
  };
}
