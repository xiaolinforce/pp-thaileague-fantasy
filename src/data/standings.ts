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
  fixtures,
  standingsCompetitions,
  standingsSeasons,
  seasons,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/context";
import {
  standingsSnapshotRowId,
  type StandingsEditorRow,
  type StandingsEditorTable,
  type StandingsFixtureData,
  type StandingsSnapshotTable,
} from "@/lib/standings-snapshot";
import {
  NEUTRAL_TEAM_COLORS,
  type ClubColorPalette,
  type CompetitionClubView,
  type LocalizedText,
} from "@/lib/competition-types";
import {
  compareStandings,
  EMPTY_STANDING_COUNTS,
  recentForm,
  standingsFromResults,
  type FormResult,
  type MatchResult,
  type StandingZone,
} from "@/lib/fantasy/competition-standings";
import { nationalTeamFlagCode } from "@/lib/football-team-identity";
import { getFootballClubIdentities } from "./football-team-identities";
import {
  readPublishedStandingsCatalog,
  readPublishedStandingsSnapshot,
  type StandingsCatalogCompetition,
} from "./standings-catalog";

export const STANDINGS_CACHE_TAG = "competition-standings";
const DEFAULT_CLUB_COLORS: ClubColorPalette = [
  NEUTRAL_TEAM_COLORS[0],
  NEUTRAL_TEAM_COLORS[1],
  NEUTRAL_TEAM_COLORS[1],
  NEUTRAL_TEAM_COLORS[0],
];

export type LeagueTableRow = {
  entryId: string;
  position: number;
  club: CompetitionClubView;
  flagCode: string | null;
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
  id: string;
  name: LocalizedText | null;
  rows: LeagueTableRow[];
  zones: StandingZone[];
  showForm: boolean;
};

export type LeagueTableData = {
  tables: LeagueTable[];
  catalog: StandingsCatalogCompetition[];
  selection: { competition: string; season: string };
};

export function hasStandingsRows(data: LeagueTableData) {
  return data.tables.some(({ rows }) => rows.length > 0);
}

export type AdminStandingsWorkspace = {
  revision: string | null;
  tables: StandingsEditorTable[];
  fixtures: { id: string; name: LocalizedText }[];
  fixtureData: Record<string, StandingsFixtureData>;
};

function localized(
  th: string | null,
  en: string | null,
  fallback: string,
): LocalizedText {
  return { th: th || en || fallback, en: en || th || fallback };
}

async function loadClubs(seasonId: string, activeOnly = true) {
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
        activeOnly ? eq(competitionEntries.isActive, true) : undefined,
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

const getCachedCatalog = unstable_cache(
  readPublishedStandingsCatalog,
  ["standings-catalog-v4"],
  { revalidate: 300, tags: [STANDINGS_CACHE_TAG] },
);

const getCachedSnapshot = unstable_cache(
  readPublishedStandingsSnapshot,
  ["standings-snapshot-v4"],
  { revalidate: 300, tags: [STANDINGS_CACHE_TAG] },
);

const getCachedFixtureContext = unstable_cache(
  async (seasonId: string) => {
    const [clubs, results] = await Promise.all([
      loadClubs(seasonId, false),
      loadResults(seasonId),
    ]);
    return { clubs: [...clubs], results };
  },
  ["standings-fixture-context"],
  { revalidate: 300, tags: ["fixtures-dataset"] },
);

function publicTable(
  table: StandingsSnapshotTable,
  fixtureContext: Map<
    string,
    Awaited<ReturnType<typeof getCachedFixtureContext>>
  >,
  identities: Awaited<ReturnType<typeof getFootballClubIdentities>>,
): LeagueTable {
  const context = table.fixtureSeasonId
    ? fixtureContext.get(table.fixtureSeasonId)
    : undefined;
  const clubByEntry = new Map(context?.clubs);
  return {
    id: table.id,
    name: table.name,
    zones: table.zones ?? [],
    showForm: Boolean(table.fixtureSeasonId),
    rows: table.rows.map((row, index) => {
      const id = standingsSnapshotRowId(row, index);
      const club = row.entryId ? clubByEntry.get(row.entryId) : undefined;
      const identity = club
        ? identities.byId.get(club.id)
        : identities.find(row.name.th, row.name.en);
      const usesFixtureName =
        club && row.name.th === club.name.th && row.name.en === club.name.en;
      return {
        entryId: id,
        position: index + 1,
        club: {
          id: club?.id ?? id,
          name: row.name,
          shortName: usesFixtureName ? club.shortName : row.name,
          abbreviation:
            row.abbreviation ??
            club?.abbreviation ??
            row.name.en.slice(0, 3).toUpperCase(),
          colors: identity?.colors ?? club?.colors ?? DEFAULT_CLUB_COLORS,
        },
        flagCode: club || identity ? null : nationalTeamFlagCode(row.name),
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        goalsFor: row.goalsFor,
        goalsAgainst: row.goalsAgainst,
        points: row.points,
        goalDifference: row.goalsFor - row.goalsAgainst,
        pointsAdjustment: row.points - row.won * 3 - row.drawn,
        form:
          row.entryId && context
            ? recentForm(row.entryId, context.results)
            : [],
      };
    }),
  };
}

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
  // Older links can still use the separately published ACL Elite West slug.
  const requestedCompetition =
    request.competition === "acl-elite-west" &&
    !catalogBySlug.has("acl-elite-west")
      ? "acl-elite"
      : request.competition;
  const requested = published.filter(
    (row) => row.competitionSlug === requestedCompetition,
  );
  const selected =
    requested.find((row) => row.seasonSlug === request.season) ??
    requested.find((row) => row.isCurrent) ??
    requested[0] ??
    published.find((row) => row.isFeatured) ??
    published.find((row) => row.isCurrent) ??
    published[0];

  const saved = selected ? await getCachedSnapshot(selected.id) : undefined;
  const groups = saved?.snapshot?.groups ?? [];
  const fixtureIds = [
    ...new Set(
      groups.flatMap((table) =>
        table.fixtureSeasonId ? [table.fixtureSeasonId] : [],
      ),
    ),
  ];
  const [fixtureContexts, identities] = await Promise.all([
    Promise.all(
      fixtureIds.map(
        async (id) => [id, await getCachedFixtureContext(id)] as const,
      ),
    ),
    getFootballClubIdentities(),
  ]);
  const fixtureContext = new Map(fixtureContexts);
  const tables = groups.map((table) =>
    publicTable(table, fixtureContext, identities),
  );
  return {
    tables: tables.length
      ? tables
      : [{ id: "table", name: null, rows: [], zones: [], showForm: false }],
    catalog: [...catalogBySlug.values()],
    selection: {
      competition: selected?.competitionSlug ?? "",
      season: selected?.seasonSlug ?? "",
    },
  };
}

async function loadStandingsFixtureData(
  seasonId: string,
): Promise<StandingsFixtureData> {
  const [clubByEntry, results] = await Promise.all([
    loadClubs(seasonId),
    loadResults(seasonId),
  ]);
  const clubs = [...clubByEntry.entries()]
    .map(([entryId, club]) => ({
      entryId,
      name: club.name,
      colors: club.colors,
    }))
    .sort((a, b) => a.name.th.localeCompare(b.name.th, "th"));
  const computed = standingsFromResults(
    clubs.map((club) => club.entryId),
    results,
  );
  const rows: StandingsEditorRow[] = clubs.map(({ entryId, name }) => ({
    id: entryId,
    entryId,
    name,
    abbreviation: clubByEntry.get(entryId)?.abbreviation,
    ...(computed.get(entryId) ?? EMPTY_STANDING_COUNTS),
  }));
  rows.sort(compareStandings);
  return {
    clubs,
    rows,
    resultCount: results.length,
    throughMatchweek: results.reduce<number | null>(
      (max, result) =>
        max === null || result.matchweek > max ? result.matchweek : max,
      null,
    ),
  };
}

export async function getAdminStandingsFixture(fixtureSeasonId: string) {
  await requireAdmin();
  if (
    typeof fixtureSeasonId !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(fixtureSeasonId)
  ) {
    throw new Error("Invalid fixture season.");
  }
  return loadStandingsFixtureData(fixtureSeasonId);
}

export async function getAdminStandingsWorkspace(
  competition: string,
  season: string,
): Promise<AdminStandingsWorkspace> {
  await requireAdmin();
  const [[selected], options] = await Promise.all([
    db
      .select({
        snapshot: standingsSeasons.snapshot,
        revision: standingsSeasons.snapshotRevision,
      })
      .from(standingsSeasons)
      .innerJoin(
        standingsCompetitions,
        eq(standingsSeasons.competitionId, standingsCompetitions.id),
      )
      .where(
        and(
          eq(standingsCompetitions.slug, competition),
          eq(standingsSeasons.slug, season),
        ),
      ),
    db
      .select({
        id: competitionSeasons.id,
        th: competitionSeasons.nameTh,
        en: competitionSeasons.nameEn,
        label: seasons.name,
      })
      .from(competitionSeasons)
      .innerJoin(seasons, eq(competitionSeasons.seasonId, seasons.id))
      .orderBy(
        asc(competitionSeasons.nameTh),
        asc(competitionSeasons.startsOn),
      ),
  ]);
  const tables = (selected?.snapshot?.groups ?? []).map(
    (table): StandingsEditorTable => ({
      id: table.id,
      name: table.name,
      fixtureSeasonId: table.fixtureSeasonId,
      throughMatchweek: table.throughMatchweek ?? null,
      zones: table.zones ?? [],
      rows: table.rows.map((row, index): StandingsEditorRow => ({
        id: standingsSnapshotRowId(row, index),
        entryId: row.entryId,
        name: row.name,
        abbreviation: row.abbreviation,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        goalsFor: row.goalsFor,
        goalsAgainst: row.goalsAgainst,
        pointsAdjustment: row.points - row.won * 3 - row.drawn,
      })),
    }),
  );
  const fixtureIds = [
    ...new Set(
      tables.flatMap((table) =>
        table.fixtureSeasonId ? [table.fixtureSeasonId] : [],
      ),
    ),
  ];
  const fixtureData = Object.fromEntries(
    await Promise.all(
      fixtureIds.map(
        async (id) => [id, await loadStandingsFixtureData(id)] as const,
      ),
    ),
  );
  for (const table of tables) {
    if (table.fixtureSeasonId && !table.rows.length) {
      table.rows = fixtureData[table.fixtureSeasonId].rows.map((row) => ({
        ...row,
        ...EMPTY_STANDING_COUNTS,
      }));
    }
  }
  return {
    revision: selected?.revision ?? null,
    tables,
    fixtures: options.map(({ id, th, en, label }) => ({
      id,
      name: {
        th: th.includes(label) ? th : `${th} · ${label}`,
        en: en.includes(label) ? en : `${en} · ${label}`,
      },
    })),
    fixtureData,
  };
}
