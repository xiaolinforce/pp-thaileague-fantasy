import type { LiveMatchEvent, LivePhase, ScoreObservation } from "./model";
import type {
  InspectProviderMatch,
  ProviderMatchEvidence,
} from "./inspection-evidence";
import {
  competitionSlug,
  count,
  readText,
  record,
  regulationClock,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";
import {
  matchPublishedTeams,
  matchesPublishedTeamSide,
  normalizeLiveTeamName,
} from "./team-identity";
import { BANGKOK_TIME_ZONE } from "../thai-football-month";

function miss(
  diagnostics: ProviderDiagnostic[] | undefined,
  reason: ProviderDiagnostic["reason"],
) {
  diagnostics?.push({ stage: "match", reason });
  return null;
}

const phases = new Map<string, LivePhase>([
  ["1st half", "live"],
  ["2nd half", "second-half"],
  ["half time", "halftime"],
  ["halftime", "halftime"],
  ["half-time", "halftime"],
  ["finished", "finished"],
  ["ended", "finished"],
  ["full time", "finished"],
]);

function observation(
  source: "365scores" | "flashscore",
  status: unknown,
  clock: unknown,
  homeScore: unknown,
  awayScore: unknown,
  diagnostics?: ProviderDiagnostic[],
): ScoreObservation | null {
  const phase = typeof status === "string" && phases.get(status.toLowerCase());
  if (!phase) return miss(diagnostics, "no-playing-phase");
  const home = count(homeScore);
  const away = count(awayScore);
  if (home === undefined || away === undefined)
    return miss(diagnostics, "invalid-score");
  const result = { source, phase, home, away, observedAt: Date.now() };
  if (phase === "finished" || phase === "halftime") return result;
  const first = phase === "live";
  if (typeof clock === "string" && /^(45|90)\+\d{0,2}$/.test(clock)) {
    if (!clock.startsWith(first ? "45+" : "90+"))
      return miss(diagnostics, "invalid-score");
    return { ...result, stoppageMinute: clock };
  }
  const minute = count(clock);
  if (
    minute === undefined ||
    minute < (first ? 0 : 45) ||
    minute > (first ? 69 : 114)
  )
    return miss(diagnostics, "invalid-score");
  return { ...result, ...regulationClock(minute, first ? 45 : 90) };
}

export async function read365Scores(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const competition = competitionSlug(fixture);
  const supported = competition === "thai-league-1";
  if (!supported && !inspect) return null;
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff)) return miss(diagnostics, "match-mismatch");
  const url = new URL(
    inspect
      ? "https://webws.365scores.com/web/games/allscores/"
      : "https://webws.365scores.com/web/games/",
  );
  url.search = new URLSearchParams({
    appTypeId: "5",
    langId: "1",
    timezoneName: BANGKOK_TIME_ZONE,
  }).toString();
  if (inspect) {
    const day = new Intl.DateTimeFormat("en-GB", {
      timeZone: BANGKOK_TIME_ZONE,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(kickoff);
    url.searchParams.set("sports", "1");
    url.searchParams.set("startDate", day);
    url.searchParams.set("endDate", day);
  } else {
    url.searchParams.set("competitions", "475");
  }
  const text = await readText(url, signal, diagnostics);
  if (text === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return miss(diagnostics, "invalid-json");
  }
  if (!record(data) || !Array.isArray(data.games))
    return miss(diagnostics, "invalid-payload");
  const knownLeagueId =
    competition === "thai-league-1"
      ? 475
      : competition === "asean-club-championship-shopee-cup"
        ? 8490
        : undefined;
  const matches = [];
  for (const game of data.games) {
    if (
      record(game) &&
      (inspect || game.competitionId === 475) &&
      typeof game.startTime === "string" &&
      /(?:Z|[+-]\d\d:\d\d)$/.test(game.startTime) &&
      Date.parse(game.startTime) === kickoff &&
      record(game.homeCompetitor) &&
      record(game.awayCompetitor)
    ) {
      const home = {
        name: game.homeCompetitor.name,
        id: game.homeCompetitor.id,
      };
      const away = {
        name: game.awayCompetitor.name,
        id: game.awayCompetitor.id,
      };
      const match = matchPublishedTeams(fixture, "365scores", home, away);
      const expectedLeague =
        game.competitionId === knownLeagueId && knownLeagueId !== undefined;
      const evidence: ProviderMatchEvidence | undefined =
        typeof home.name === "string" && typeof away.name === "string"
          ? {
              home: home.name,
              away: away.name,
              kickoffAt: kickoff,
              homeId: providerTeamId(home.id),
              awayId: providerTeamId(away.id),
              status: nonPlayingStatus(game.statusText),
            }
          : undefined;
      if (
        inspect &&
        evidence &&
        !match &&
        expectedLeague &&
        matchesPublishedTeamSide(fixture, "365scores", "home", home, away) !==
          matchesPublishedTeamSide(fixture, "365scores", "away", home, away)
      )
        inspect({ ...evidence, teamMismatch: true });
      if (match)
        matches.push({
          evidence,
          expectedLeague,
          status: game.statusText,
          clock: game.gameTime,
          home: game.homeCompetitor.score,
          away: game.awayCompetitor.score,
        });
    }
  }
  if (matches.length !== 1)
    return miss(
      diagnostics,
      matches.length ? "ambiguous-match" : "match-not-found",
    );
  const game = matches[0];
  if (inspect && game.evidence) inspect(game.evidence);
  if (!supported) return miss(diagnostics, "unsupported-competition");
  if (!game.expectedLeague) return miss(diagnostics, "match-mismatch");
  return observation(
    "365scores",
    game.status === "Just Ended" ? "Finished" : game.status,
    game.clock,
    game.home,
    game.away,
    diagnostics,
  );
}

function providerTeamId(value: unknown) {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
}

function nonPlayingStatus(value: unknown) {
  if (typeof value !== "string") return undefined;
  switch (value.trim().toLowerCase()) {
    case "scheduled":
    case "not started":
    case "not yet started":
      return "scheduled";
    case "postponed":
      return "postponed";
    case "canceled":
    case "cancelled":
      return "cancelled";
  }
}

const flashOrigin = "https://www.flashscore.mobi";
const flashIds = new WeakMap<ProviderFixture, string>();
const flashLeagues = new Map([
  ["thai-league-1", "THAILAND: Thai League 1"],
  ["thai-league-2", "THAILAND: Thai League 2"],
  ["thai-league-cup", "THAILAND: League Cup"],
  ["thai-fa-cup", "THAILAND: Thai FA Cup"],
  ["asean-club-championship-shopee-cup", "ASIA: ASEAN Club Championship"],
]);
const flashTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Prague",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const flashDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Prague",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Read the mobile site's text only. Never attach third-party markup to the DOM.
function plainText(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|\s+/g, " ")
    .trim();
}

function sameFlashClubs(fixture: ProviderFixture, home: string, away: string) {
  return matchPublishedTeams(
    fixture,
    "flashscore",
    { name: home },
    { name: away },
  );
}

function* flashListings(html: string) {
  for (const section of html.split(/<h4\b[^>]*>/i)) {
    const [heading, rows] = section.split(/<\/h4>/i);
    if (!rows) continue;
    const league = plainText(heading).replace(/ Standings$/, "");
    for (const row of rows.split(/<br\s*\/?>/i)) {
      // A dismissal adds a red-card icon next to the affected club name.
      const listing = row.replace(/<img\b[^>]*\sclass="rcard-\d+"[^>]*>/gi, "");
      const match =
        /<\/span>\s*([^<]+?) - ([^<]+?)\s*<a\s+href="\/match\/([A-Za-z0-9]{8})\/(?:\?[^"]*)?"/i.exec(
          listing,
        );
      if (!match) continue;
      const [, home, away, id] = match;
      yield { id, home, away, league };
    }
  }
}

function flashClubCandidate(
  fixture: ProviderFixture,
  home: string,
  away: string,
) {
  const clubs = [{ name: home }, { name: away }] as const;
  return (
    matchesPublishedTeamSide(fixture, "flashscore", "home", ...clubs) ||
    matchesPublishedTeamSide(fixture, "flashscore", "away", ...clubs)
  );
}

async function readFlashDetail(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
) {
  const league = flashLeagues.get(competitionSlug(fixture));
  if (!league) return null;
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff) || kickoff % 60000 !== 0)
    return miss(diagnostics, "match-mismatch");
  let id = flashIds.get(fixture);
  if (!id) {
    const list = await readText(new URL(flashOrigin), signal, diagnostics);
    if (list === null) return null;
    const matches = [...flashListings(list)].filter(
      (listing) =>
        listing.league === league &&
        sameFlashClubs(fixture, listing.home, listing.away),
    );
    if (matches.length !== 1)
      return miss(
        diagnostics,
        matches.length ? "ambiguous-match" : "match-not-found",
      );
    id = matches[0].id;
  }
  const detail = await fetchFlashDetail(id, signal, diagnostics);
  if (detail === undefined) flashIds.delete(fixture);
  if (!detail) return null;
  if (
    detail.date !== formatFlashKickoff(kickoff) ||
    !sameFlashClubs(fixture, detail.home, detail.away)
  ) {
    flashIds.delete(fixture);
    return miss(diagnostics, "match-mismatch");
  }
  flashIds.set(fixture, id);
  return detail;
}

function formatFlashKickoff(kickoff: number) {
  return flashTime.format(kickoff).replaceAll("/", ".").replace(",", "");
}

async function fetchFlashDetail(
  id: string,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
) {
  const url = new URL("/match/" + id + "/", flashOrigin);
  const html = await readText(url, signal, diagnostics);
  if (html === null) return null;
  const title = /<title>([^<|]+)\|\s*([^<]+?) - ([^<]+?)<\/title>/i.exec(html);
  const date =
    /<div class="detail">\s*(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2})\s*<\/div>/i.exec(
      html,
    );
  if (!title || !date) {
    miss(diagnostics, "match-mismatch");
    return undefined;
  }
  const [, summary, home, away] = title;
  return {
    id,
    html,
    title: summary,
    home,
    away,
    date: date[1],
    dateIndex: date.index,
  };
}

async function inspectFlashDetail(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics: ProviderDiagnostic[] | undefined,
  inspect: InspectProviderMatch,
) {
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff) || kickoff % 60000 !== 0)
    return miss(diagnostics, "match-mismatch");
  const dayOffset =
    (Date.parse(flashDay.format(kickoff)) -
      Date.parse(flashDay.format(Date.now()))) /
    86_400_000;
  if (Math.abs(dayOffset) > 7) return miss(diagnostics, "search-unavailable");
  const url = new URL(flashOrigin);
  if (dayOffset) url.searchParams.set("d", String(dayOffset));
  const board = await readText(url, signal, diagnostics);
  if (board === null) return null;
  if (!/<div\b[^>]*\bid="score-data"/i.test(board))
    return miss(diagnostics, "invalid-payload");
  const league = flashLeagues.get(competitionSlug(fixture));
  const matches = [...flashListings(board)].filter(
    ({ home, away, league: heading }) =>
      sameFlashClubs(fixture, home, away) ||
      (heading === league && flashClubCandidate(fixture, home, away)),
  );
  if (matches.length > 8) return miss(diagnostics, "ambiguous-match");
  if (!matches.length) return miss(diagnostics, "match-not-found");
  const expected = formatFlashKickoff(kickoff);
  const distinct = new Map(matches.map((row) => [row.id, row]));
  if (distinct.size !== matches.length)
    return miss(diagnostics, "ambiguous-match");
  const details = await Promise.all(
    matches.map(async (listing) => ({
      listing,
      detail: await fetchFlashDetail(listing.id, signal, diagnostics),
    })),
  );
  const found = details.flatMap<{
    detail: NonNullable<Awaited<ReturnType<typeof fetchFlashDetail>>>;
    listing: (typeof matches)[number];
    candidate?: { home: string; away: string };
  }>(({ listing, detail }) => {
    if (detail?.date !== expected) return [];
    const full = sameFlashClubs(fixture, detail.home, detail.away);
    const listingMatches = sameFlashClubs(fixture, listing.home, listing.away);
    if (full && listingMatches)
      return [{ detail, listing, candidate: undefined }];
    if (listing.league !== league) return [];
    const normalize = (name: string) =>
      normalizeLiveTeamName("flashscore", name);
    if (
      !listingMatches &&
      (full ||
        (normalize(listing.home) === normalize(detail.home) &&
          normalize(listing.away) === normalize(detail.away)))
    )
      return [{ detail, listing, candidate: listing }];
    if (listingMatches && flashClubCandidate(fixture, detail.home, detail.away))
      return [{ detail, listing, candidate: detail }];
    return [];
  });
  const exact = found.filter(({ candidate }) => !candidate);
  const eligible = exact.length ? exact : found;
  if (eligible.length > 1) return miss(diagnostics, "ambiguous-match");
  if (details.some(({ detail }) => !detail)) return null;
  const selected = eligible[0];
  if (!selected) return miss(diagnostics, "match-not-found");
  const { detail, listing, candidate } = selected;
  const teams = candidate ?? detail;
  const header = plainText(detail.html.slice(0, detail.dateIndex)).slice(-120);
  const state =
    /\b(Scheduled|Not (?:Yet )?Started|Postponed|Cancel(?:l)?ed)$/i.exec(
      header,
    )?.[1];
  const status = nonPlayingStatus(state);
  inspect({
    home: flashPlayerName(teams.home),
    away: flashPlayerName(teams.away),
    kickoffAt: kickoff,
    ...(status && { status }),
    ...(candidate && { teamMismatch: true }),
  });
  return candidate
    ? miss(diagnostics, "match-mismatch")
    : { ...detail, expectedLeague: listing.league === league };
}

export async function readFlashscore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const competition = competitionSlug(fixture);
  const supported =
    competition === "thai-league-1" ||
    competition === "thai-league-2" ||
    competition === "thai-fa-cup" ||
    competition === "asean-club-championship-shopee-cup";
  if (!supported && !inspect) return null;
  const inspected =
    inspect &&
    (await inspectFlashDetail(fixture, signal, diagnostics, inspect));
  const detail = inspect
    ? inspected
    : await readFlashDetail(fixture, signal, diagnostics);
  if (!detail) return null;
  if (!supported) return miss(diagnostics, "unsupported-competition");
  if (inspected && !inspected.expectedLeague)
    return miss(diagnostics, "match-mismatch");
  const header = plainText(detail.html.slice(0, detail.dateIndex)).slice(-120);
  const score =
    /\b(\d{1,2})\s*-\s*(\d{1,2})\s*(?:\([\d,: -]+\)\s*)?([a-z0-9 -]+?)(?:\s*-\s*(\d+(?:\+\d*)?)')?$/i.exec(
      header,
    );
  if (!score) return miss(diagnostics, "invalid-score");
  const result = observation(
    "flashscore",
    score[3].trim(),
    score[4],
    score[1],
    score[2],
    diagnostics,
  );
  // A drawn FA Cup score without shootout details does not confirm a final.
  if (
    competition === "thai-fa-cup" &&
    result?.phase === "finished" &&
    result.home === result.away
  ) {
    return miss(diagnostics, "invalid-score");
  }
  return result;
}

export async function readFlashscoreCupShootout(
  fixture: ProviderFixture,
  score: { home: number; away: number },
  signal: AbortSignal,
): Promise<{ homePens: number; awayPens: number } | null> {
  if (
    competitionSlug(fixture) !== "thai-league-cup" ||
    score.home !== score.away
  )
    return null;
  const match = await readFlashDetail(fixture, signal);
  if (!match) return null;
  const matchScore =
    /^[A-Z\d]{2,5}\s+(\d{1,2})-(\d{1,2})\s+[A-Z\d]{2,5}\s*$/.exec(match.title);
  if (
    !matchScore ||
    Number(matchScore[1]) !== score.home ||
    Number(matchScore[2]) !== score.away
  )
    return null;
  const summary =
    /<div id="detail-tab-content">([\s\S]*?)(?=<h5\b|<\/body>)/i.exec(
      match.html.slice(match.dateIndex),
    )?.[1];
  const tallies = [
    ...(summary ?? "").matchAll(
      /<h4\b[^>]*>\s*Penalties:\s*<b>\s*(\d{1,2})\s*-\s*(\d{1,2})\s*<\/b>\s*<\/h4>/gi,
    ),
  ];
  if (tallies.length !== 1) return null;
  const [, home, away] = tallies[0];
  return { homePens: Number(home), awayPens: Number(away) };
}

const flashEventTypes = new Map<
  string,
  Pick<LiveMatchEvent, "kind" | "detail">
>([
  ["ball", { kind: "goal" }],
  ["y-card", { kind: "yellow-card" }],
  ["r-card", { kind: "red-card" }],
  ["yr-card", { kind: "red-card", detail: "second-yellow" }],
]);

function flashPlayerName(value: string) {
  return value
    .replace(/&#(x[a-f\d]{1,6}|\d{1,7});/gi, (_, digits: string) => {
      const point = digits.toLowerCase().startsWith("x")
        ? Number.parseInt(digits.slice(1), 16)
        : Number(digits);
      return point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .trim();
}

export async function readFlashscoreEvents(
  fixture: ProviderFixture,
  signal: AbortSignal,
): Promise<readonly LiveMatchEvent[] | null> {
  const match = await readFlashDetail(fixture, signal);
  if (!match) return null;
  const teams = /^([A-Z\d]{2,5})\s+\d{1,2}-\d{1,2}\s+([A-Z\d]{2,5})\s*$/.exec(
    match.title,
  );
  // The separate shootout section uses the same ball icon as match goals.
  const summary =
    /<div id="detail-tab-content">([\s\S]*?)(?=<h4\b[^>]*>\s*Penalties\s*:|<h5\b|<\/body>)/i.exec(
      match.html.slice(match.dateIndex),
    )?.[1];
  if (!teams || teams[1] === teams[2] || summary === undefined) return null;

  const events = new Map<string, LiveMatchEvent>();
  const row =
    /<div class="incident soccer">\s*<p class="i-field time(?:-wide)?">(\d{1,3}(?:\+\d{1,2})?)'<\/p>\s*<p class="i-field icon ([a-z-]+)">(?:&nbsp;|\s)*<\/p>([^<]*?)\s*\[([A-Z\d]{2,5})\]\s*<\/div>/g;
  for (const [, minute, icon, name, code] of summary.matchAll(row)) {
    const type = flashEventTypes.get(icon);
    if (!type || (code !== teams[1] && code !== teams[2])) continue;
    const playerDetail = /\s+\((Own goal|Penalty)?\)(?:\s+\(\))?$/i.exec(name);
    const reported = playerDetail ? name.slice(0, playerDetail.index) : name;
    // A goal can include the assisting player in parentheses before a trailing ().
    const scorer =
      type.kind === "goal" ? reported.replace(/\s+\([^()]+\)$/, "") : reported;
    const player = flashPlayerName(scorer);
    if (player.length > 120 || /[<>\p{Cc}]/u.test(player)) continue;
    const team = code === teams[1] ? "home" : "away";
    const detail = playerDetail?.[1]?.toLowerCase();
    const eventDetail =
      type.kind === "goal" && detail
        ? detail === "penalty"
          ? "penalty"
          : "own-goal"
        : type.detail;
    const id = ["flashscore", match.id, icon, team, minute, player].join(":");
    events.set(id, {
      id,
      kind: type.kind,
      detail: eventDetail,
      team,
      minute,
      player,
    });
  }
  return [...events.values()];
}
