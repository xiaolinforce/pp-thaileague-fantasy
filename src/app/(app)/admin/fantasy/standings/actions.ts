"use server";

import { refresh, updateTag } from "next/cache";
import { transactionDb } from "@/db/transaction";
import { getCompetitionSeasonId, STANDINGS_CACHE_TAG } from "@/data/standings";
import { requireAdmin } from "@/lib/auth/context";
import type { LocalizedText } from "@/lib/competition-types";
import type { StandingsSubmission } from "@/lib/fantasy/competition-standings";
import {
  saveCompetitionStandings,
  StandingsSaveError,
} from "@/lib/fantasy/competition-standings-service";
import {
  importStandingsTable,
  saveStandingsCompetition,
  saveStandingsSeason,
} from "@/lib/standings-catalog-service";
import { StandingsCatalogError } from "@/lib/standings-snapshot";
import { standingsHref } from "./catalog-copy";

const REASON_LIMIT = 500;

export async function saveStandingsAction(input: {
  submission: StandingsSubmission;
  expectedUpdatedAt: string | null;
  reason: string;
}) {
  const { auditActor } = await requireAdmin();
  const reason = input.reason.trim().slice(0, REASON_LIMIT) || null;
  try {
    const seasonId = await getCompetitionSeasonId();
    const result = await transactionDb.transaction((tx) =>
      saveCompetitionStandings(tx, {
        seasonId,
        submission: {
          throughMatchweek: input.submission.throughMatchweek,
          zones: input.submission.zones,
          rows: input.submission.rows.map((row) => ({
            entryId: String(row.entryId),
            won: row.won,
            drawn: row.drawn,
            lost: row.lost,
            goalsFor: row.goalsFor,
            goalsAgainst: row.goalsAgainst,
            pointsAdjustment: row.pointsAdjustment,
          })),
        },
        expectedUpdatedAt: input.expectedUpdatedAt,
        reason,
        changedBy: auditActor,
      }),
    );
    if (!result.unchanged) {
      updateTag(STANDINGS_CACHE_TAG);
      refresh();
    }
    return { ok: true as const, ...result };
  } catch (error) {
    if (error instanceof StandingsSaveError)
      return {
        ok: false as const,
        message: { th: error.messageTh, en: error.message },
      };
    throw error;
  }
}

type CatalogResult =
  { ok: true; href?: string } | { ok: false; message: LocalizedText };

async function saveCatalogChange(
  save: () => Promise<unknown>,
  nextHref?: string,
): Promise<CatalogResult> {
  try {
    await save();
  } catch (error) {
    if (error instanceof StandingsCatalogError) {
      return { ok: false, message: { th: error.messageTh, en: error.message } };
    }
    throw error;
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

export async function importStandingsAction(
  competition: string,
  season: string,
  expectedUpdatedAt: string | null,
  data: FormData,
) {
  const { auditActor } = await requireAdmin();
  return saveCatalogChange(() =>
    importStandingsTable({
      competition,
      season,
      sourceUrl: field(data, "sourceUrl"),
      rawJson: field(data, "snapshot"),
      expectedUpdatedAt,
      changedBy: auditActor,
    }),
  );
}
