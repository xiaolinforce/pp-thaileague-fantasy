import type { LiveMatchEvent, LivePhase, ScoreObservation } from "./model";
import type { InspectProviderMatch } from "./inspection-evidence";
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
  if (competitionSlug(fixture) !== "thai-league-1")
    return miss(inspect ? diagnostics : undefined, "unsupported-competition");
  const url = new URL(
    "https://webws.365scores.com/web/games/?appTypeId=5&langId=1&timezoneName=Asia%2FBangkok&competitions=475",
  );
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
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  const matches = [];
  for (const game of data.games) {
    if (
      record(game) &&
      game.competitionId === 475 &&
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
      if (
        inspect &&
        typeof home.name === "string" &&
        typeof away.name === "string"
      ) {
        if (
          match ||
          matchesPublishedTeamSide(fixture, "365scores", "home", home, away) ||
          matchesPublishedTeamSide(fixture, "365scores", "away", home, away)
        )
          inspect({
            home: home.name,
            away: away.name,
            kickoffAt: kickoff,
            homeId:
              typeof home.id === "number" || typeof home.id === "string"
                ? String(home.id)
                : undefined,
            awayId:
              typeof away.id === "number" || typeof away.id === "string"
                ? String(away.id)
                : undefined,
            status: nonPlayingStatus(game.statusText),
            ...(match ? {} : { teamMismatch: true }),
          });
      }
      if (match)
        matches.push({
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
  return observation(
    "365scores",
    game.status === "Just Ended" ? "Finished" : game.status,
    game.clock,
    game.home,
    game.away,
    diagnostics,
  );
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

function findFlashId(
  html: string,
  league: string,
  fixture: ProviderFixture,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
) {
  const matches: string[] = [];
  const possible = new Map<
    string,
    { id: string; home: string; away: string }
  >();
  for (const section of html.split(/<h4\b[^>]*>/i)) {
    const [heading, rows] = section.split(/<\/h4>/i);
    if (!rows || plainText(heading).replace(/ Standings$/, "") !== league)
      continue;
    for (const row of rows.split(/<br\s*\/?>/i)) {
      // A dismissal adds a red-card icon next to the affected club name.
      const listing = row.replace(/<img\b[^>]*\sclass="rcard-\d+"[^>]*>/gi, "");
      const match =
        /<\/span>\s*([^<]+?) - ([^<]+?)\s*<a\s+href="\/match\/([A-Za-z0-9]{8})\/(?:\?[^"]*)?"/i.exec(
          listing,
        );
      if (!match) continue;
      const [, home, away, id] = match;
      if (sameFlashClubs(fixture, home, away)) matches.push(id);
      else if (inspect && flashClubCandidate(fixture, home, away))
        possible.set(JSON.stringify([id, home, away]), { id, home, away });
    }
  }
  const [candidate] = possible.values();
  if (matches.length === 0 && possible.size === 1 && candidate)
    return { id: candidate.id, listing: candidate };
  if (matches.length !== 1)
    return miss(
      diagnostics,
      matches.length ? "ambiguous-match" : "match-not-found",
    );
  return { id: matches[0], listing: undefined };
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
  inspect?: InspectProviderMatch,
) {
  const league = flashLeagues.get(competitionSlug(fixture));
  if (!league) return null;
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff) || kickoff % 60000 !== 0)
    return miss(diagnostics, "match-mismatch");
  let id = flashIds.get(fixture);
  let listing: { home: string; away: string } | undefined;
  if (!id) {
    const list = await readText(new URL(flashOrigin), signal, diagnostics);
    if (list === null) return null;
    const found = findFlashId(list, league, fixture, diagnostics, inspect);
    if (!found) return null;
    ({ id, listing } = found);
  }
  const url = new URL("/match/" + id + "/", flashOrigin);
  const html = await readText(url, signal, diagnostics);
  if (html === null) return null;
  const title = /<title>([^<|]+)\|\s*([^<]+?) - ([^<]+?)<\/title>/i.exec(html);
  const date =
    /<div class="detail">\s*(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2})\s*<\/div>/i.exec(
      html,
    );
  const expected = flashTime
    .format(kickoff)
    .replaceAll("/", ".")
    .replace(",", "");
  if (!title || !date || date[1] !== expected) {
    flashIds.delete(fixture);
    return miss(diagnostics, "match-mismatch");
  }
  const [, summary, home, away] = title;
  const matchedTeams = sameFlashClubs(fixture, home, away);
  if (listing || !matchedTeams) {
    let candidate: { home: string; away: string } | undefined;
    if (listing) {
      const normalize = (name: string) =>
        normalizeLiveTeamName("flashscore", name);
      // The detail can corroborate the match while using different spellings.
      if (
        matchedTeams ||
        (normalize(listing.home) === normalize(home) &&
          normalize(listing.away) === normalize(away))
      )
        candidate = listing;
    } else if (flashClubCandidate(fixture, home, away)) {
      candidate = { home, away };
    }
    if (inspect && candidate)
      inspect({
        home: flashPlayerName(candidate.home),
        away: flashPlayerName(candidate.away),
        kickoffAt: kickoff,
        teamMismatch: true,
      });
    flashIds.delete(fixture);
    return miss(diagnostics, "match-mismatch");
  }
  if (inspect) {
    const header = plainText(html.slice(0, date.index)).slice(-120);
    const state =
      /\b(Scheduled|Not (?:Yet )?Started|Postponed|Cancel(?:l)?ed)$/i.exec(
        header,
      )?.[1];
    inspect({
      home: flashPlayerName(home),
      away: flashPlayerName(away),
      kickoffAt: kickoff,
      status: nonPlayingStatus(state),
    });
  }
  flashIds.set(fixture, id);
  return { id, html, title: summary, dateIndex: date.index };
}

export async function readFlashscore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
  inspect?: InspectProviderMatch,
): Promise<ScoreObservation | null> {
  const competition = competitionSlug(fixture);
  if (
    competition !== "thai-league-1" &&
    competition !== "thai-league-2" &&
    competition !== "asean-club-championship-shopee-cup"
  )
    return miss(inspect ? diagnostics : undefined, "unsupported-competition");
  const detail = await readFlashDetail(fixture, signal, diagnostics, inspect);
  if (!detail) return null;
  const header = plainText(detail.html.slice(0, detail.dateIndex)).slice(-120);
  const score =
    /\b(\d{1,2})\s*-\s*(\d{1,2})\s*(?:\([\d,: -]+\)\s*)?([a-z0-9 -]+?)(?:\s*-\s*(\d+(?:\+\d*)?)')?$/i.exec(
      header,
    );
  if (!score) return miss(diagnostics, "invalid-score");
  return observation(
    "flashscore",
    score[3].trim(),
    score[4],
    score[1],
    score[2],
    diagnostics,
  );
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
