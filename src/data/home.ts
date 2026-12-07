import "server-only";

import * as Sentry from "@sentry/nextjs";
import { and, asc, eq, gt } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { fantasyGameweeks, fantasySeasons } from "@/db/schema";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import {
  getDeadlineLabels,
  type DeadlineLabels,
} from "@/lib/fantasy/deadline-presentation";
import { FANTASY_SEASON_SLUG } from "@/lib/fantasy/provisioning";
import type { NewsFeedCard } from "@/lib/news";
import { getFixturesDataset, type FixturesDataset } from "./fixtures";
import { listPublishedNews } from "./news";
import { getLeagueTable, type LeagueTableData } from "./standings";
import {
  getNextThaiFootballMatchDay,
  type ThaiFootballMatchDay,
} from "./thai-football";

const HOME_STANDINGS_LIMIT = 8;
const HOME_NEWS_LIMIT = 3;

type HomeFixture = FixturesDataset["fixtures"][number];

export type HomeFantasyGameweek = {
  number: number;
  deadline: DeadlineLabels;
};

export type HomeFixtures = {
  gameweek: number | null;
  fixtures: HomeFixture[];
  next: HomeFixture | null;
};

export type HomeStandings = {
  competition: LeagueTableData["catalog"][number]["name"] | null;
  season: string | null;
  table: LeagueTableData["tables"][number] | null;
  rows: LeagueTableData["tables"][number]["rows"];
};

export type HomeOverview = {
  fantasy: PromiseSettledResult<HomeFantasyGameweek | null>;
  fixtures: PromiseSettledResult<HomeFixtures>;
  standings: PromiseSettledResult<HomeStandings>;
  thaiFootball: PromiseSettledResult<ThaiFootballMatchDay | null>;
  news: PromiseSettledResult<NewsFeedCard[]>;
};

function kickoffTime(fixture: HomeFixture) {
  return fixture.kickoffAt ? Date.parse(fixture.kickoffAt) : Infinity;
}

/** The open Gameweek whose stored deadline is still ahead, if any. */
async function getOpenFantasyGameweek(
  now: Date,
): Promise<HomeFantasyGameweek | null> {
  const [gameweek] = await db
    .select({
      number: fantasyGameweeks.number,
      deadlineAt: fantasyGameweeks.deadlineAt,
    })
    .from(fantasyGameweeks)
    .innerJoin(
      fantasySeasons,
      eq(fantasyGameweeks.fantasySeasonId, fantasySeasons.id),
    )
    .where(
      and(
        eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
        eq(fantasyGameweeks.status, "open"),
        gt(fantasyGameweeks.deadlineAt, now),
      ),
    )
    .orderBy(asc(fantasyGameweeks.number))
    .limit(1);

  return gameweek
    ? {
        number: gameweek.number,
        deadline: getDeadlineLabels(gameweek.deadlineAt.toISOString()),
      }
    : null;
}

async function getHomeFixtures(now: number): Promise<HomeFixtures> {
  const data = await getFixturesDataset();
  const gameweek = data.currentGameweek;
  const fixtures = data.fixtures
    .filter((fixture) => fixture.matchweek === gameweek)
    .sort((a, b) => kickoffTime(a) - kickoffTime(b));
  const next =
    data.fixtures
      .filter(
        (fixture) =>
          fixture.status === "scheduled" && kickoffTime(fixture) > now,
      )
      .sort((a, b) => kickoffTime(a) - kickoffTime(b))[0] ?? null;

  return {
    gameweek,
    fixtures,
    next,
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
  const [fantasy, fixtures, standings, thaiFootball, news] =
    await Promise.allSettled([
      getOpenFantasyGameweek(now),
      getHomeFixtures(now.getTime()),
      getHomeStandings(),
      getNextThaiFootballMatchDay(now),
      getHomeNews(language),
    ]);
  const sections = { fantasy, fixtures, standings, thaiFootball, news };
  for (const [section, result] of Object.entries(sections)) {
    if (result.status === "rejected") {
      Sentry.captureException(result.reason, {
        tags: { page: "home", section },
      });
    }
  }
  return sections;
}
