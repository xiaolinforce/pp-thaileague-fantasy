import "server-only";

import * as Sentry from "@sentry/nextjs";
import { connection } from "next/server";

import type { InterfaceLanguage } from "@/lib/auth/preferences";
import type { NewsFeedCard } from "@/lib/news";
import type { LiveProvider } from "@/lib/live-scores/sources";
import { getFixturesDataset, type FixturesDataset } from "./fixtures";
import { getLiveScoreSettings } from "./live-score-settings";
import { listPublishedNews } from "./news";
import { getLeagueTable, type LeagueTableData } from "./standings";
import {
  getNextThaiFootballMatchDay,
  type ThaiFootballMatchDay,
} from "./thai-football";

const HOME_STANDINGS_LIMIT = 6;
const HOME_NEWS_LIMIT = 3;
const HOME_THAI_FOOTBALL_LIMIT = 5;

type HomeFixture = FixturesDataset["fixtures"][number];

export type HomeFixtures = {
  gameweek: number | null;
  organizerTournamentId: string;
  fixtures: HomeFixture[];
};

export type HomeStandings = {
  competition: LeagueTableData["catalog"][number]["name"] | null;
  season: string | null;
  table: LeagueTableData["tables"][number] | null;
  rows: LeagueTableData["tables"][number]["rows"];
};

export type HomeOverview = {
  fixtures: PromiseSettledResult<HomeFixtures>;
  standings: PromiseSettledResult<HomeStandings>;
  thaiFootball: PromiseSettledResult<ThaiFootballMatchDay | null>;
  news: PromiseSettledResult<NewsFeedCard[]>;
  /** Live-score sources the admin enabled for the public calendars. */
  liveProviders: PromiseSettledResult<LiveProvider[]>;
};

function kickoffTime(fixture: HomeFixture) {
  return fixture.kickoffAt ? Date.parse(fixture.kickoffAt) : Infinity;
}

async function getHomeFixtures(): Promise<HomeFixtures> {
  const data = await getFixturesDataset();
  const gameweek = data.currentGameweek;
  const fixtures = data.fixtures
    .filter((fixture) => fixture.matchweek === gameweek)
    .sort((a, b) => kickoffTime(a) - kickoffTime(b));
  return {
    gameweek,
    organizerTournamentId: data.organizerTournamentId,
    fixtures,
  };
}

async function getHomeStandings(): Promise<HomeStandings> {
  const data = await getLeagueTable();
  const competition = data.catalog.find(
    ({ slug }) => slug === data.selection.competition,
  );
  const season = competition?.seasons.find(
    ({ slug }) => slug === data.selection.season,
  );
  const table = data.tables.find(({ rows }) => rows.length > 0) ?? null;

  return {
    competition: competition?.name ?? null,
    season: season?.name.th ?? null,
    table,
    rows: table?.rows.slice(0, HOME_STANDINGS_LIMIT) ?? [],
  };
}

/** Today's or the next match day's earliest kickoffs, capped for the preview. */
async function getHomeThaiFootball(
  now: Date,
): Promise<ThaiFootballMatchDay | null> {
  const day = await getNextThaiFootballMatchDay(now);
  return day
    ? { ...day, matches: day.matches.slice(0, HOME_THAI_FOOTBALL_LIMIT) }
    : null;
}

async function getHomeNews(language: InterfaceLanguage) {
  const { articles } = await listPublishedNews({
    language,
    query: "",
    tags: [],
    page: 1,
  });
  return articles.slice(0, HOME_NEWS_LIMIT);
}

/**
 * Reads each home summary independently so one unavailable source leaves the
 * other previews usable.
 */
export async function getHomeOverview(
  language: InterfaceLanguage,
): Promise<HomeOverview> {
  await connection();
  const now = new Date();
  const [fixtures, standings, thaiFootball, news, liveProviders] =
    await Promise.allSettled([
      getHomeFixtures(),
      getHomeStandings(),
      getHomeThaiFootball(now),
      getHomeNews(language),
      getLiveScoreSettings().then(({ enabled }) => enabled),
    ]);
  const sections = {
    fixtures,
    standings,
    thaiFootball,
    news,
    liveProviders,
  };
  for (const [section, result] of Object.entries(sections)) {
    if (result.status === "rejected") {
      Sentry.captureException(result.reason, {
        tags: { page: "home", section },
      });
    }
  }
  return sections;
}
