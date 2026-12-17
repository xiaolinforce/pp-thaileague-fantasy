import "server-only";
import { COMPETITION_SEASON_EXTERNAL_ID } from "@/lib/fantasy/season";

import { and, asc, eq, gte, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  clubs,
  competitionEntries,
  competitionSeasons,
  thaiFootballExternalTeams,
  thaiFootballMatches,
} from "@/db/schema";
import { BANGKOK_TIME_ZONE } from "@/lib/thai-football-month";
import { LIVE_MATCH_WINDOW_MS } from "@/lib/live-scores/model";
import { getFootballClubIdentities } from "./football-team-identities";

type Team = {
  liveScoreTeamId: string | null;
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
  organizerMatchId: string | null;
  organizerTournamentId: string | null;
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
        sql`(select competition_id from competition_seasons where external_id = ${COMPETITION_SEASON_EXTERNAL_ID} limit 1)`,
      ),
    )
    .orderBy(asc(clubs.nameTh));
}

export async function getThaiFootballExternalTeamOptions(
  database: Pick<typeof db, "select"> = db,
) {
  const teams = thaiFootballExternalTeams;
  return database
    .select({
      id: teams.id,
      nameTh: teams.nameTh,
      nameEn: teams.nameEn,
      shortNameTh: teams.shortNameTh,
      shortNameEn: teams.shortNameEn,
      kind: teams.kind,
      countryCode: teams.countryCode,
      revision: teams.revision,
    })
    .from(teams)
    .orderBy(
      asc(sql`coalesce(${teams.nameTh}, ${teams.nameEn})`),
      asc(teams.id),
    );
}

export async function getThaiFootballYears(): Promise<number[]> {
  const rows = await db
    .selectDistinct({
      year: sql<number>`extract(year from ${thaiFootballMatches.matchDate})::int`,
    })
    .from(thaiFootballMatches);
  return rows.map(({ year }) => year);
}

export type ThaiFootballMatchDay = {
  date: string;
  matches: ThaiFootballMatch[];
};

export async function getThaiFootballMatches(
  month: string,
): Promise<ThaiFootballMatch[]> {
  const start = `${month}-01`;
  return readThaiFootballMatches(
    and(
      gte(thaiFootballMatches.matchDate, start),
      lt(
        thaiFootballMatches.matchDate,
        sql`(${start}::date + interval '1 month')::date`,
      ),
    )!,
  );
}

export async function getThaiFootballMatch(id: string) {
  const [match] = await readThaiFootballMatches(eq(thaiFootballMatches.id, id));
  return match ?? null;
}

export async function getLiveThaiFootballMatches(now: number) {
  const bangkokDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: BANGKOK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const days = new Set([
    bangkokDate.format(now - LIVE_MATCH_WINDOW_MS),
    bangkokDate.format(now),
  ]);
  return readThaiFootballMatches(
    and(
      inArray(thaiFootballMatches.matchDate, [...days]),
      inArray(thaiFootballMatches.status, ["scheduled", "live"]),
    )!,
  );
}

const upcomingStatuses = ["scheduled", "time_tbc", "live"] as const;

/**
 * Today's Bangkok date while it has a match, even once every match has
 * finished; otherwise the first later date that still has a scheduled or live
 * match. Returns that day's scheduled, live, finished and postponed matches.
 */
export async function getNextThaiFootballMatchDay(
  now = new Date(),
): Promise<ThaiFootballMatchDay | null> {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: BANGKOK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [next] = await db
    .select({ matchDate: thaiFootballMatches.matchDate })
    .from(thaiFootballMatches)
    .where(
      and(
        gte(thaiFootballMatches.matchDate, today),
        or(
          inArray(thaiFootballMatches.status, [...upcomingStatuses]),
          and(
            eq(thaiFootballMatches.matchDate, today),
            eq(thaiFootballMatches.status, "finished"),
          ),
        ),
      ),
    )
    .orderBy(asc(thaiFootballMatches.matchDate))
    .limit(1);
  if (!next) return null;

  const matches = await readThaiFootballMatches(
    and(
      eq(thaiFootballMatches.matchDate, next.matchDate),
      inArray(thaiFootballMatches.status, [
        ...upcomingStatuses,
        "finished",
        "postponed",
      ]),
    )!,
  );
  return { date: next.matchDate, matches };
}

async function readThaiFootballMatches(
  where: SQL,
): Promise<ThaiFootballMatch[]> {
  const homeTeam = alias(thaiFootballExternalTeams, "home_external_team");
  const awayTeam = alias(thaiFootballExternalTeams, "away_external_team");
  const [matches, identities] = await Promise.all([
    db
      .select({
        match: thaiFootballMatches,
        home: {
          shortNameTh: homeTeam.shortNameTh,
          shortNameEn: homeTeam.shortNameEn,
        },
        away: {
          shortNameTh: awayTeam.shortNameTh,
          shortNameEn: awayTeam.shortNameEn,
        },
      })
      .from(thaiFootballMatches)
      .leftJoin(
        homeTeam,
        eq(thaiFootballMatches.homeExternalTeamId, homeTeam.id),
      )
      .leftJoin(
        awayTeam,
        eq(thaiFootballMatches.awayExternalTeamId, awayTeam.id),
      )
      .where(where)
      .orderBy(
        asc(thaiFootballMatches.matchDate),
        asc(thaiFootballMatches.kickoffTime),
        asc(thaiFootballMatches.id),
      ),
    getFootballClubIdentities(),
  ]);

  return matches.map(({ match, home, away }) => {
    const organizerLink = match.sourceUrl?.match(
      /^https:\/\/(?:www\.)?thaileague\.co\.th\/(?:fixtures|results)\/(\d+)\/match\/(\d+)\/?(?:[?#]|$)/i,
    );
    const organizerKey = match.sourceKey?.match(/^thai-league:(\d+)$/);
    const team = (side: "home" | "away"): Team => {
      const clubId = match[`${side}ClubId`];
      const club = clubId ? identities.byId.get(clubId) : undefined;
      const name = match[`${side}Name`];
      const nameEn = match[`${side}NameEn`];
      const fullNameEn = nameEn || (!name ? club?.nameEn : null) || null;
      const isClub = match[`${side}Kind`] === "club";
      const countryCode = match[`${side}CountryCode`];
      const identity = isClub
        ? (club ?? identities.find(name, nameEn))
        : undefined;
      const external = side === "home" ? home : away;
      const colors = identity?.colors;
      const flagCode =
        isClub && (colors || countryCode === "th") ? null : countryCode;
      return {
        liveScoreTeamId:
          clubId ??
          (side === "home"
            ? match.homeExternalTeamId
            : match.awayExternalTeamId),
        name: name || (!nameEn ? club?.nameTh : null) || null,
        nameEn: fullNameEn,
        shortNameTh: match[`${side}ExternalTeamId`]
          ? external?.shortNameTh || null
          : identity?.shortNameTh || null,
        shortNameEn: match[`${side}ExternalTeamId`]
          ? external?.shortNameEn || null
          : identity?.shortNameEn ||
            (isClub ? (fullNameEn?.replace(/\s+FC$/i, "") ?? null) : null),
        color: colors?.[0] ?? null,
        secondaryColor: colors?.[1] ?? null,
        flagCode,
      };
    };
    return {
      id: match.id,
      organizerMatchId: organizerLink?.[2] ?? organizerKey?.[1] ?? null,
      organizerTournamentId: organizerLink?.[1] ?? null,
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
