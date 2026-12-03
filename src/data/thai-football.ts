import "server-only";

import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  clubs,
  clubVisualIdentities,
  competitionEntries,
  competitionSeasons,
  thaiFootballMatches,
} from "@/db/schema";

type Team = {
  name: string | null;
  nameEn: string | null;
  shortNameTh: string | null;
  shortNameEn: string | null;
  color: string | null;
  secondaryColor: string | null;
  flagCode: string | null;
};

export type ThaiFootballMatch = {
  id: string;
  matchDate: string;
  kickoffAt: string | null;
  status: "scheduled" | "live" | "finished" | "postponed" | "cancelled";
  competition: string;
  competitionEn: string | null;
  round: string | null;
  roundEn: string | null;
  venue: string | null;
  venueEn: string | null;
  home: Team;
  away: Team;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  sourceUrl: string | null;
  highlightUrl: string | null;
};

export async function getThaiLeagueClubOptions(
  database: Pick<typeof db, "selectDistinct"> = db,
) {
  // Include all persisted top-flight seasons so cup results retain club colors.
  return database
    .selectDistinct({
      id: clubs.id,
      slug: clubs.slug,
      nameTh: clubs.nameTh,
      nameEn: clubs.nameEn,
    })
    .from(competitionEntries)
    .innerJoin(clubs, eq(competitionEntries.clubId, clubs.id))
    .innerJoin(
      competitionSeasons,
      eq(competitionEntries.competitionSeasonId, competitionSeasons.id),
    )
    .where(
      eq(
        competitionSeasons.competitionId,
        sql`(select competition_id from competition_seasons where external_id = '224' limit 1)`,
      ),
    )
    .orderBy(asc(clubs.nameTh));
}

export async function getThaiFootballYears(): Promise<number[]> {
  const rows = await db
    .selectDistinct({
      year: sql<number>`extract(year from ${thaiFootballMatches.matchDate})::int`,
    })
    .from(thaiFootballMatches);
  return rows.map(({ year }) => year);
}

export async function getThaiFootballMatches(
  month: string,
): Promise<ThaiFootballMatch[]> {
  const start = `${month}-01`;
  const homeClub = alias(clubs, "home_club");
  const awayClub = alias(clubs, "away_club");
  const homeColors = alias(clubVisualIdentities, "home_colors");
  const awayColors = alias(clubVisualIdentities, "away_colors");
  const rows = await db
    .select({
      match: thaiFootballMatches,
      homeClub: {
        nameTh: homeClub.nameTh,
        nameEn: homeClub.nameEn,
        shortNameTh: homeClub.shortNameTh,
        shortNameEn: homeClub.shortNameEn,
      },
      awayClub: {
        nameTh: awayClub.nameTh,
        nameEn: awayClub.nameEn,
        shortNameTh: awayClub.shortNameTh,
        shortNameEn: awayClub.shortNameEn,
      },
      homeColors: {
        primary: homeColors.topLeftColor,
        secondary: homeColors.topRightColor,
      },
      awayColors: {
        primary: awayColors.topLeftColor,
        secondary: awayColors.topRightColor,
      },
    })
    .from(thaiFootballMatches)
    .leftJoin(homeClub, eq(thaiFootballMatches.homeClubId, homeClub.id))
    .leftJoin(awayClub, eq(thaiFootballMatches.awayClubId, awayClub.id))
    .leftJoin(homeColors, eq(thaiFootballMatches.homeClubId, homeColors.clubId))
    .leftJoin(awayColors, eq(thaiFootballMatches.awayClubId, awayColors.clubId))
    .where(
      and(
        gte(thaiFootballMatches.matchDate, start),
        lt(
          thaiFootballMatches.matchDate,
          sql`(${start}::date + interval '1 month')::date`,
        ),
      ),
    )
    .orderBy(
      asc(thaiFootballMatches.matchDate),
      asc(thaiFootballMatches.kickoffTime),
      asc(thaiFootballMatches.id),
    );

  return rows.map((row) => {
    const { match } = row;
    const team = (side: "home" | "away"): Team => {
      const club = row[`${side}Club`];
      const colors = row[`${side}Colors`];
      const name = match[`${side}Name`];
      const nameEn = match[`${side}NameEn`];
      const fullNameEn = nameEn || (!name ? club?.nameEn : null) || null;
      const isClub = match[`${side}Kind`] === "club";
      const countryCode = match[`${side}CountryCode`];
      const flagCode = isClub && countryCode === "th" ? null : countryCode;
      return {
        name: name || (!nameEn ? club?.nameTh : null) || null,
        nameEn: fullNameEn,
        shortNameTh: club?.shortNameTh || null,
        shortNameEn:
          club?.shortNameEn ||
          (isClub ? (fullNameEn?.replace(/\s+FC$/i, "") ?? null) : null),
        color: flagCode ? null : (colors?.primary ?? "var(--orange)"),
        secondaryColor: colors?.secondary ?? null,
        flagCode,
      };
    };
    return {
      id: match.id,
      matchDate: match.matchDate,
      kickoffAt: match.kickoffTime
        ? new Date(
            `${match.matchDate}T${match.kickoffTime}:00+07:00`,
          ).toISOString()
        : null,
      status: match.status === "time_tbc" ? "scheduled" : match.status,
      competition: match.competition,
      competitionEn: match.competitionEn,
      round: match.round,
      roundEn: match.roundEn,
      venue: match.venue,
      venueEn: match.venueEn,
      home: team("home"),
      away: team("away"),
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      homePenalties: match.homePenalties,
      awayPenalties: match.awayPenalties,
      sourceUrl: match.sourceUrl,
      highlightUrl: match.highlightUrl,
    };
  });
}
