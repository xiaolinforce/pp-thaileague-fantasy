import "server-only";

import { and, asc, eq, isNotNull } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";

import { db } from "@/db";
import {
  clubs,
  clubVisualIdentities,
  competitionEntries,
  competitionSeasons,
  competitionStandings,
  fixtures,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/context";
import {
  DEFAULT_STANDINGS_COMPETITION,
  FIXTURE_STANDINGS_SEASON,
} from "@/lib/standings-snapshot";
import type {
  ClubColorPalette,
  CompetitionClubView,
  LocalizedText,
} from "@/lib/competition-types";
import {
  compareStandings,
  EMPTY_STANDING_COUNTS,
  recentForm,
  resolveStandingsZones,
  standingsFromResults,
  type FormResult,
  type MatchResult,
  type StandingEntryInput,
  type StandingZone,
} from "@/lib/fantasy/competition-standings";
import {
  FIXTURE_COMPETITION_EXTERNAL_ID,
  readPublishedStandingsCatalog,
  readPublishedStandingsSnapshot,
  type StandingsCatalogCompetition,
} from "./standings-catalog";

export const STANDINGS_CACHE_TAG = "competition-standings";
const DEFAULT_CLUB_COLORS: ClubColorPalette = [
  "#E7E5E4",
  "#D6D3D1",
  "#D6D3D1",
  "#E7E5E4",
];

export type LeagueTableRow = {
  entryId: string;
  position: number;
  club: CompetitionClubView;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  pointsAdjustment: number;
  points: number;
  form: FormResult[];
};

type LeagueTable = {
  rows: LeagueTableRow[];
  zones: StandingZone[];
  throughMatchweek: number | null;
  updatedAt: string | null;
};

export type LeagueTableData = LeagueTable & {
  catalog: StandingsCatalogCompetition[];
  selection: { competition: string; season: string };
  sourceUrl?: string;
  groups?: {
    id: string;
    name: LocalizedText;
    rows: LeagueTableRow[];
    zones: StandingZone[];
  }[];
};

export type AdminStandingsClub = {
  entryId: string;
  name: LocalizedText;
  colors: ClubColorPalette;
};

export type AdminStandingsEditorData = {
  clubs: AdminStandingsClub[];
  /** Saved table in position order, or every club at zero when none exists. */
  rows: StandingEntryInput[];
  zones: StandingZone[];
  throughMatchweek: number | null;
  updatedAt: string | null;
  updatedBy: string | null;
  saved: boolean;
  /** Suggested table built from completed fixtures with recorded scores. */
  fromResults: {
    rows: StandingEntryInput[];
    throughMatchweek: number | null;
    resultCount: number;
  };
};

function localized(
  th: string | null,
  en: string | null,
  fallback: string,
): LocalizedText {
  return { th: th || en || fallback, en: en || th || fallback };
}

export async function getCompetitionSeasonId() {
  const season = await db.query.competitionSeasons.findFirst({
    columns: { id: true },
    where: eq(competitionSeasons.externalId, FIXTURE_COMPETITION_EXTERNAL_ID),
  });
  if (!season) throw new Error("Competition season 2026/27 was not found.");
  return season.id;
}

async function loadClubs(seasonId: string) {
  const rows = await db
    .select({
      entry: competitionEntries,
      club: clubs,
      identity: clubVisualIdentities,
    })
    .from(competitionEntries)
    .innerJoin(clubs, eq(competitionEntries.clubId, clubs.id))
    .leftJoin(clubVisualIdentities, eq(clubVisualIdentities.clubId, clubs.id))
    .where(
      and(
        eq(competitionEntries.competitionSeasonId, seasonId),
        eq(competitionEntries.isActive, true),
      ),
    );
  return new Map<string, CompetitionClubView>(
    rows.map(({ entry, club, identity }) => [
      entry.id,
      {
        id: club.id,
        name: localized(entry.displayNameTh, entry.displayNameEn, club.nameEn),
        shortName: localized(
          club.shortNameTh,
          club.shortNameEn,
          entry.abbreviation || club.nameEn,
        ),
        abbreviation:
          entry.abbreviation ||
          club.abbreviation ||
          club.nameEn.slice(0, 3).toUpperCase(),
        colors: identity
          ? [
              identity.topLeftColor,
              identity.topRightColor,
              identity.bottomLeftColor,
              identity.bottomRightColor,
            ]
          : DEFAULT_CLUB_COLORS,
      },
    ]),
  );
}

/** Completed fixtures with scores, oldest first. */
async function loadResults(seasonId: string) {
  const rows = await db
    .select({
      homeEntryId: fixtures.homeEntryId,
      awayEntryId: fixtures.awayEntryId,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      matchweek: fixtures.matchweek,
    })
    .from(fixtures)
    .where(
      and(
        eq(fixtures.competitionSeasonId, seasonId),
        eq(fixtures.status, "finished"),
        isNotNull(fixtures.homeScore),
        isNotNull(fixtures.awayScore),
      ),
    )
    .orderBy(asc(fixtures.kickoffAt), asc(fixtures.matchweek));
  return rows.map((row) => ({
    homeEntryId: row.homeEntryId,
    awayEntryId: row.awayEntryId,
    homeScore: row.homeScore ?? 0,
    awayScore: row.awayScore ?? 0,
    matchweek: row.matchweek,
  })) satisfies Array<MatchResult & { matchweek: number }>;
}

async function loadPublishedStandings(seasonId: string) {
  // Read ranks and zone settings from the same database snapshot.
  const rows = await db
    .select({
      zoneSettings: {
        standingsZones: competitionSeasons.standingsZones,
        continentalPlaces: competitionSeasons.continentalPlaces,
        relegationPlaces: competitionSeasons.relegationPlaces,
      },
      standing: competitionStandings,
    })
    .from(competitionSeasons)
    .leftJoin(
      competitionStandings,
      eq(competitionStandings.competitionSeasonId, competitionSeasons.id),
    )
    .where(eq(competitionSeasons.id, seasonId))
    .orderBy(asc(competitionStandings.position));

  if (!rows[0]) throw new Error("Competition season was not found.");
  return {
    zoneSettings: rows[0].zoneSettings,
    saved: rows.flatMap(({ standing }) => (standing ? [standing] : [])),
  };
}

async function loadFixtureLeagueTable(): Promise<LeagueTable> {
  const seasonId = await getCompetitionSeasonId();
  const [clubByEntry, results, { zoneSettings, saved }] = await Promise.all([
    loadClubs(seasonId),
    loadResults(seasonId),
    loadPublishedStandings(seasonId),
  ]);
  const rows = saved.flatMap((row): LeagueTableRow[] => {
    const club = clubByEntry.get(row.competitionEntryId);
    if (!club) return [];
    return [
      {
        entryId: row.competitionEntryId,
        position: row.position,
        club,
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        goalsFor: row.goalsFor,
        goalsAgainst: row.goalsAgainst,
        goalDifference: row.goalsFor - row.goalsAgainst,
        pointsAdjustment: row.pointsAdjustment,
        points: row.points,
        form: recentForm(row.competitionEntryId, results),
      },
    ];
  });
  const latest = saved.reduce<Date | null>(
    (max, row) => (!max || row.updatedAt > max ? row.updatedAt : max),
    null,
  );
  const visiblePositions = new Set(rows.map((row) => row.position));
  const zones = resolveStandingsZones(
    zoneSettings,
    saved.at(-1)?.position ?? 0,
  ).filter((zone) =>
    zone.positions.some((position) => visiblePositions.has(position)),
  );
  return {
    rows,
    zones,
    throughMatchweek: saved[0]?.throughMatchweek ?? null,
    updatedAt: latest?.toISOString() ?? null,
  };
}

const getCachedLeagueTable = unstable_cache(
  loadFixtureLeagueTable,
  ["competition-standings-table-v3"],
  { revalidate: 300, tags: [STANDINGS_CACHE_TAG, "fixtures-dataset"] },
);

const getCachedCatalog = unstable_cache(
  readPublishedStandingsCatalog,
  ["standings-catalog"],
  { revalidate: 300, tags: [STANDINGS_CACHE_TAG] },
);

const getCachedSnapshot = unstable_cache(
  readPublishedStandingsSnapshot,
  ["standings-snapshot"],
  { revalidate: 300, tags: [STANDINGS_CACHE_TAG] },
);

export async function getLeagueTable(
  request: { competition?: string; season?: string } = {},
): Promise<LeagueTableData> {
  await connection();
  const published = await getCachedCatalog();
  const catalogBySlug = new Map<string, StandingsCatalogCompetition>();
  for (const entry of published) {
    let competition = catalogBySlug.get(entry.competitionSlug);
    if (!competition) {
      competition = {
        slug: entry.competitionSlug,
        name: { th: entry.nameTh, en: entry.nameEn },
        seasons: [],
      };
      catalogBySlug.set(competition.slug, competition);
    }
    competition.seasons.push({
      slug: entry.seasonSlug,
      name: { th: entry.label, en: entry.label },
      isCurrent: entry.isCurrent,
    });
  }
  const catalog = [...catalogBySlug.values()];
  const defaultSelection = {
    competition: DEFAULT_STANDINGS_COMPETITION,
    season: FIXTURE_STANDINGS_SEASON,
  };
  const competition =
    catalogBySlug.get(request.competition ?? DEFAULT_STANDINGS_COMPETITION) ??
    catalogBySlug.get(DEFAULT_STANDINGS_COMPETITION);
  const season =
    competition?.seasons.find(
      (entry) =>
        entry.slug === request.season &&
        competition.slug === request.competition,
    ) ??
    competition?.seasons.find((entry) => entry.isCurrent) ??
    competition?.seasons[0];
  const selected = published.find(
    (entry) =>
      entry.competitionSlug === competition?.slug &&
      entry.seasonSlug === season?.slug,
  );
  if (
    selected &&
    (selected.competitionSlug !== defaultSelection.competition ||
      selected.seasonSlug !== defaultSelection.season)
  ) {
    const saved = await getCachedSnapshot(selected.id);
    if (saved?.snapshot && saved.sourceUrl) {
      const groups = saved.snapshot.groups.map((group) => ({
        id: group.id,
        name: group.name,
        zones: [],
        rows: group.rows.map(
          ({ name, abbreviation, ...row }, index): LeagueTableRow => {
            const id = `${group.id}-${index + 1}`;
            return {
              ...row,
              position: index + 1,
              entryId: id,
              club: {
                id,
                name,
                shortName: name,
                abbreviation: abbreviation ?? name.en.slice(0, 3).toUpperCase(),
                colors: DEFAULT_CLUB_COLORS,
              },
              goalDifference: row.goalsFor - row.goalsAgainst,
              pointsAdjustment: row.points - row.won * 3 - row.drawn,
              form: [],
            };
          },
        ),
      }));
      const namedGroups = groups.flatMap((group) =>
        group.name ? [{ ...group, name: group.name }] : [],
      );
      return {
        catalog,
        selection: {
          competition: selected.competitionSlug,
          season: selected.seasonSlug,
        },
        rows: namedGroups.length ? [] : (groups[0]?.rows ?? []),
        groups: namedGroups,
        zones: [],
        updatedAt: saved.updatedAt
          ? new Date(saved.updatedAt).toISOString()
          : null,
        throughMatchweek: null,
        sourceUrl: saved.sourceUrl,
      };
    }
  }
  return {
    ...(await getCachedLeagueTable()),
    catalog,
    selection: defaultSelection,
  };
}

export async function getAdminStandingsEditor(): Promise<AdminStandingsEditorData> {
  await requireAdmin();
  const seasonId = await getCompetitionSeasonId();
  const [clubByEntry, results, { zoneSettings, saved }] = await Promise.all([
    loadClubs(seasonId),
    loadResults(seasonId),
    loadPublishedStandings(seasonId),
  ]);
  const clubList = [...clubByEntry.entries()]
    .map(([entryId, club]) => ({
      entryId,
      name: club.name,
      colors: club.colors,
    }))
    .sort((a, b) => a.name.th.localeCompare(b.name.th, "th"));
  const entryIds = clubList.map((club) => club.entryId);
  const order = new Map(clubList.map((club, index) => [club.entryId, index]));

  const savedRows = saved
    .filter((row) => clubByEntry.has(row.competitionEntryId))
    .map((row) => ({
      entryId: row.competitionEntryId,
      won: row.won,
      drawn: row.drawn,
      lost: row.lost,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      pointsAdjustment: row.pointsAdjustment,
    }));
  // Clubs added after the last save join the bottom of the table at zero.
  const savedIds = new Set(savedRows.map((row) => row.entryId));
  const rows = [
    ...savedRows,
    ...entryIds
      .filter((id) => !savedIds.has(id))
      .map((entryId) => ({ entryId, ...EMPTY_STANDING_COUNTS })),
  ];

  const computed = standingsFromResults(entryIds, results);
  const computedRows = entryIds
    .map((entryId) => ({
      entryId,
      ...(computed.get(entryId) ?? EMPTY_STANDING_COUNTS),
    }))
    .sort(
      (a, b) =>
        compareStandings(a, b) ||
        (order.get(a.entryId) ?? 0) - (order.get(b.entryId) ?? 0),
    );
  const lastSaved = saved.reduce<(typeof saved)[number] | null>(
    (max, row) => (!max || row.updatedAt > max.updatedAt ? row : max),
    null,
  );

  return {
    clubs: clubList,
    rows,
    zones: resolveStandingsZones(
      zoneSettings,
      saved.at(-1)?.position ?? clubList.length,
    ),
    throughMatchweek: saved[0]?.throughMatchweek ?? null,
    updatedAt: lastSaved?.updatedAt.toISOString() ?? null,
    updatedBy: lastSaved?.updatedBy ?? null,
    saved: saved.length > 0,
    fromResults: {
      rows: computedRows,
      throughMatchweek: results.reduce<number | null>(
        (max, r) => (max === null || r.matchweek > max ? r.matchweek : max),
        null,
      ),
      resultCount: results.length,
    },
  };
}
