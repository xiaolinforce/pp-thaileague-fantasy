"use server";

import { refresh, updateTag } from "next/cache";
import {
  getAdminStandingsFixture,
  STANDINGS_CACHE_TAG,
} from "@/data/standings";
import { requireAdmin } from "@/lib/auth/context";
import type { LocalizedText } from "@/lib/competition-types";
import {
  saveSeasonStandings,
  saveStandingsCompetition,
  saveStandingsSeason,
  setFeaturedStandingsSeason,
} from "@/lib/standings-catalog-service";
import {
  StandingsCatalogError,
  type StandingsEditorTable,
} from "@/lib/standings-snapshot";
import { standingsHref } from "./catalog-copy";

type SaveError = { ok: false; message: LocalizedText };

function saveError(error: unknown): SaveError {
  if (error instanceof StandingsCatalogError) {
    return { ok: false, message: { th: error.messageTh, en: error.message } };
  }
  throw error;
}

type CatalogResult = { ok: true; href?: string } | SaveError;

async function saveCatalogChange(
  save: () => Promise<unknown>,
  nextHref?: string,
): Promise<CatalogResult> {
  try {
    await save();
  } catch (error) {
    return saveError(error);
  }
  updateTag(STANDINGS_CACHE_TAG);
  if (nextHref) return { ok: true, href: nextHref };
  refresh();
  return { ok: true };
}

function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveCompetitionAction(
  existingSlug: string | null,
  data: FormData,
) {
  const { auditActor } = await requireAdmin();
  const slug = existingSlug ?? field(data, "slug");
  const create = existingSlug === null;
  return saveCatalogChange(
    () =>
      saveStandingsCompetition({
        slug,
        create,
        name: { th: field(data, "nameTh"), en: field(data, "nameEn") },
        changedBy: auditActor,
      }),
    create ? standingsHref(slug, null, true) : undefined,
  );
}

export async function saveSeasonAction(
  competition: string,
  existingSlug: string | null,
  data: FormData,
) {
  const { auditActor } = await requireAdmin();
  const slug = existingSlug ?? field(data, "slug");
  const create = existingSlug === null;
  return saveCatalogChange(
    () =>
      saveStandingsSeason({
        competition,
        slug,
        create,
        label: field(data, "label"),
        isCurrent: field(data, "isCurrent") === "yes",
        isPublished: field(data, "isPublished") === "yes",
        changedBy: auditActor,
      }),
    create ? standingsHref(competition, slug, true) : undefined,
  );
}

export async function saveSeasonTablesAction(
  competition: string,
  season: string,
  expectedRevision: string | null,
  tables: StandingsEditorTable[],
  reason?: string,
) {
  const { auditActor } = await requireAdmin();
  try {
    const revision = await saveSeasonStandings({
      competition,
      season,
      tables,
      expectedRevision,
      reason,
      changedBy: auditActor,
    });
    if (revision !== expectedRevision) {
      updateTag(STANDINGS_CACHE_TAG);
      refresh();
    }
    return { ok: true as const, revision };
  } catch (error) {
    return saveError(error);
  }
}

export async function setDefaultStandingsSeasonAction(
  competition: string,
  season: string,
) {
  const { auditActor } = await requireAdmin();
  return saveCatalogChange(() =>
    setFeaturedStandingsSeason({ competition, season, changedBy: auditActor }),
  );
}

export async function loadStandingsFixtureAction(fixtureSeasonId: string) {
  await requireAdmin();
  return getAdminStandingsFixture(fixtureSeasonId);
}
