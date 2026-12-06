import type { LivePhase, ScoreObservation } from "./model";
import {
  competitionSlug,
  count,
  readText,
  record,
  teamSlug,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";

const aliases = new Map([
  ["ayutthaya-fc", "ayutthaya-united"],
  ["uthai-thani", "uthai-thani-forest"],
  ["thai-port-fc", "port-fc"],
  ["buriram", "buriram-united"],
  ["ratchaburi", "ratchaburi-fc"],
  ["muang-thong-united", "muangthong-united"],
  ["satun-fc", "pt-satun-fc"],
  ["nong-bua-pitchaya", "nongbua-pitchaya-fc"],
  ["nakhon-ratchasima-fc", "nakhon-ratchasima-mazda-fc"],
  ["chainat", "chainat-hornbill-fc"],
]);

function club(name: unknown) {
  const key = teamSlug(
    typeof name === "string" ? name.replace(/\bUtd\b/gi, "United") : name,
  );
  return aliases.get(key) ?? key;
}

function sameClubs(fixture: ProviderFixture, home: unknown, away: unknown) {
  const homeClub = club(home);
  const awayClub = club(away);
  return (
    !!homeClub &&
    !!awayClub &&
    homeClub === club(fixture.homeName) &&
    awayClub === club(fixture.awayName)
  );
}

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
  if (typeof clock === "string" && /^(45|90)\+\d{1,2}$/.test(clock)) {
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
  return { ...result, minute };
}

export async function read365Scores(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<ScoreObservation | null> {
  if (competitionSlug(fixture) !== "thai-league-1") return null;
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
      record(game.awayCompetitor) &&
      sameClubs(fixture, game.homeCompetitor.name, game.awayCompetitor.name)
    )
      matches.push({
        status: game.statusText,
        clock: game.gameTime,
        home: game.homeCompetitor.score,
        away: game.awayCompetitor.score,
      });
  }
  if (matches.length !== 1)
    return miss(
      diagnostics,
      matches.length ? "ambiguous-match" : "match-not-found",
    );
  const game = matches[0];
  return observation(
    "365scores",
    game.status,
    game.clock,
    game.home,
    game.away,
    diagnostics,
  );
}

const flashOrigin = "https://www.flashscore.mobi";
const flashIds = new WeakMap<ProviderFixture, string>();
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

function findFlashId(
  html: string,
  league: string,
  fixture: ProviderFixture,
  diagnostics?: ProviderDiagnostic[],
) {
  const matches: string[] = [];
  for (const section of html.split(/<h4\b[^>]*>/i)) {
    const [heading, rows] = section.split(/<\/h4>/i);
    if (!rows || plainText(heading).replace(/ Standings$/, "") !== league)
      continue;
    for (const row of rows.split(/<br\s*\/?>/i)) {
      const match =
        /<\/span>\s*([^<]+?) - ([^<]+?)\s*<a\s+href="\/match\/([A-Za-z0-9]{8})\/(?:\?[^"]*)?"/i.exec(
          row,
        );
      if (match && sameClubs(fixture, match[1], match[2]))
        matches.push(match[3]);
    }
  }
  if (matches.length !== 1)
    return miss(
      diagnostics,
      matches.length ? "ambiguous-match" : "match-not-found",
    );
  return matches[0];
}

export async function readFlashscore(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<ScoreObservation | null> {
  const competition = competitionSlug(fixture);
  if (competition !== "thai-league-1" && competition !== "thai-league-2")
    return null;
  const kickoff = Date.parse(fixture.kickoffAt ?? "");
  if (!Number.isFinite(kickoff) || kickoff % 60000 !== 0)
    return miss(diagnostics, "match-mismatch");
  let id = flashIds.get(fixture);
  if (!id) {
    const list = await readText(new URL(flashOrigin), signal, diagnostics);
    if (list === null) return null;
    const league =
      competition === "thai-league-1"
        ? "THAILAND: Thai League 1"
        : "THAILAND: Thai League 2";
    const found = findFlashId(list, league, fixture, diagnostics);
    if (!found) return null;
    id = found;
  }
  const url = new URL("/match/" + id + "/", flashOrigin);
  const html = await readText(url, signal, diagnostics);
  if (html === null) return null;
  const title = /<title>[^<|]+\|\s*([^<]+?) - ([^<]+?)<\/title>/i.exec(html);
  const date =
    /<div class="detail">\s*(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2})\s*<\/div>/i.exec(
      html,
    );
  const expected = flashTime
    .format(kickoff)
    .replaceAll("/", ".")
    .replace(",", "");
  if (
    !title ||
    !sameClubs(fixture, title[1], title[2]) ||
    !date ||
    date[1] !== expected
  ) {
    flashIds.delete(fixture);
    return miss(diagnostics, "match-mismatch");
  }
  flashIds.set(fixture, id);
  const header = plainText(html.slice(0, date.index)).slice(-120);
  const score =
    /\b(\d{1,2})\s*-\s*(\d{1,2})\s*(?:\([\d,: -]+\)\s*)?([a-z0-9 -]+?)(?:\s*-\s*(\d+(?:\+\d+)?)')?$/i.exec(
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
