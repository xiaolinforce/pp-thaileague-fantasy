import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  competitionSeasons,
  competitionStandings,
  standingsCompetitions,
  standingsSeasons,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/context";
import type { LocalizedText } from "@/lib/competition-types";
import { isFixtureStandingsSeason } from "@/lib/standings-snapshot";

export const FIXTURE_COMPETITION_EXTERNAL_ID = "224";

export type StandingsCatalogCompetition = {
  slug: string;
  name: LocalizedText;
  seasons: { slug: string; name: LocalizedText; isCurrent: boolean }[];
};

export async function readPublishedStandingsCatalog() {
  return db
    .select({
      competitionSlug: standingsCompetitions.slug,
      nameTh: standingsCompetitions.nameTh,
      nameEn: standingsCompetitions.nameEn,
      id: standingsSeasons.id,
      seasonSlug: standingsSeasons.slug,
      label: standingsSeasons.label,
      isCurrent: standingsSeasons.isCurrent,
    })
    .from(standingsCompetitions)
    .innerJoin(
      standingsSeasons,
      eq(standingsSeasons.competitionId, standingsCompetitions.id),
    )
    .where(eq(standingsSeasons.isPublished, true))
    .orderBy(
      asc(standingsCompetitions.slug),
      desc(standingsSeasons.label),
      desc(standingsSeasons.slug),
    );
}

export async function readPublishedStandingsSnapshot(id: string) {
  const [row] = await db
    .select({
      snapshot: standingsSeasons.snapshot,
      sourceUrl: standingsSeasons.sourceUrl,
      updatedAt: standingsSeasons.snapshotUpdatedAt,
    })
    .from(standingsSeasons)
    .where(
      and(eq(standingsSeasons.id, id), eq(standingsSeasons.isPublished, true)),
    );
  return row;
}

export async function getAdminStandingsCatalog() {
  await requireAdmin();
  const [rows, [fixtureStats]] = await Promise.all([
    db
      .select({
        competitionSlug: standingsCompetitions.slug,
        nameTh: standingsCompetitions.nameTh,
        nameEn: standingsCompetitions.nameEn,
        slug: standingsSeasons.slug,
        label: standingsSeasons.label,
        isCurrent: standingsSeasons.isCurrent,
        isPublished: standingsSeasons.isPublished,
        sourceUrl: standingsSeasons.sourceUrl,
        updatedAt: standingsSeasons.snapshotUpdatedAt,
        rowCount: sql<number>`(select coalesce(sum(jsonb_array_length(item->'rows')), 0)::int
          from jsonb_array_elements(${standingsSeasons.snapshot}->'groups') item)`,
      })
      .from(standingsCompetitions)
      .leftJoin(
        standingsSeasons,
        eq(standingsSeasons.competitionId, standingsCompetitions.id),
      )
      .orderBy(
        asc(standingsCompetitions.slug),
        desc(standingsSeasons.label),
        desc(standingsSeasons.slug),
      ),
    db
      .select({
        rowCount: sql<number>`count(*)::int`,
        updatedAt: sql<string | null>`max(${competitionStandings.updatedAt})`,
      })
      .from(competitionStandings)
      .innerJoin(
        competitionSeasons,
        eq(competitionStandings.competitionSeasonId, competitionSeasons.id),
      )
      .where(
        eq(competitionSeasons.externalId, FIXTURE_COMPETITION_EXTERNAL_ID),
      ),
  ]);
  type Season = {
    slug: string;
    label: string;
    isCurrent: boolean;
    isPublished: boolean;
    isLegacy: boolean;
    sourceUrl: string | null;
    updatedAt: string | null;
    rowCount: number;
  };
  const catalog = new Map<
    string,
    { slug: string; name: LocalizedText; seasons: Season[] }
  >();
  for (const row of rows) {
    let competition = catalog.get(row.competitionSlug);
    if (!competition) {
      competition = {
        slug: row.competitionSlug,
        name: { th: row.nameTh, en: row.nameEn },
        seasons: [],
      };
      catalog.set(competition.slug, competition);
    }
    if (row.slug === null || row.label === null) continue;
    const isLegacy = isFixtureStandingsSeason(competition.slug, row.slug);
    competition.seasons.push({
      slug: row.slug,
      label: row.label,
      isCurrent: row.isCurrent === true,
      isPublished: row.isPublished === true,
      isLegacy,
      sourceUrl: row.sourceUrl,
      updatedAt: isLegacy
        ? fixtureStats?.updatedAt
          ? new Date(fixtureStats.updatedAt).toISOString()
          : null
        : (row.updatedAt?.toISOString() ?? null),
      rowCount: isLegacy ? (fixtureStats?.rowCount ?? 0) : row.rowCount,
    });
  }
  return [...catalog.values()];
}
