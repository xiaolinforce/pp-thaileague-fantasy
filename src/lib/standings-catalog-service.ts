import "server-only";

import { and, eq } from "drizzle-orm";
import {
  fantasyAdminAuditLog,
  standingsCompetitions,
  standingsSeasons,
} from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import type { LocalizedText } from "@/lib/competition-types";
import type { FantasyTransaction } from "@/lib/fantasy/season-lock";
import {
  DEFAULT_STANDINGS_COMPETITION,
  isFixtureStandingsSeason,
  parseStandingsSnapshot,
  parseStandingsSourceUrl,
  STANDINGS_SLUG_PATTERN,
  StandingsCatalogError,
} from "@/lib/standings-snapshot";

function catalogError(en: string, th: string): never {
  throw new StandingsCatalogError(en, th);
}

function field(value: string, max: number) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > max) {
    catalogError(
      `Enter a name or label of at most ${max} characters.`,
      `กรุณากรอกชื่อไม่เกิน ${max} ตัวอักษร`,
    );
  }
  return trimmed;
}

function checkSlug(slug: string) {
  if (
    typeof slug !== "string" ||
    slug.length > 64 ||
    !STANDINGS_SLUG_PATTERN.test(slug)
  ) {
    catalogError(
      "Use up to 64 lowercase letters, numbers and hyphens for the URL slug.",
      "กรุณาใช้ตัวอักษรอังกฤษตัวเล็ก ตัวเลข และขีดกลางไม่เกิน 64 ตัวสำหรับรหัสในลิงก์",
    );
  }
}

async function lockCompetition(tx: FantasyTransaction, slug: string) {
  const [competition] = await tx
    .select()
    .from(standingsCompetitions)
    .where(eq(standingsCompetitions.slug, slug))
    .for("update");
  if (!competition)
    catalogError("Competition not found.", "ไม่พบรายการแข่งขัน");
  return competition;
}

export async function saveStandingsCompetition(input: {
  slug: string;
  name: LocalizedText;
  create: boolean;
  changedBy: string;
}) {
  const { slug, name, create, changedBy } = input;
  checkSlug(slug);
  const values = { nameTh: field(name?.th, 120), nameEn: field(name?.en, 120) };
  await transactionDb.transaction(async (tx) => {
    const before = create ? null : await lockCompetition(tx, slug);
    const [row] = before
      ? await tx
          .update(standingsCompetitions)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(standingsCompetitions.id, before.id))
          .returning()
      : await tx
          .insert(standingsCompetitions)
          .values({ slug, ...values })
          .onConflictDoNothing({ target: standingsCompetitions.slug })
          .returning();
    if (!row)
      catalogError(
        "This competition slug already exists.",
        "รหัสรายการนี้มีอยู่แล้ว",
      );
    await tx.insert(fantasyAdminAuditLog).values({
      action: create
        ? "create_standings_competition"
        : "update_standings_competition",
      entityType: "standings_competition",
      entityId: row.id,
      changedBy,
      before: before
        ? { slug, nameTh: before.nameTh, nameEn: before.nameEn }
        : null,
      after: { slug, ...values },
    });
  });
}

export async function saveStandingsSeason(input: {
  competition: string;
  slug: string;
  label: string;
  isCurrent: boolean;
  isPublished: boolean;
  create: boolean;
  changedBy: string;
}) {
  const { competition, slug, create, isCurrent, isPublished, changedBy } =
    input;
  checkSlug(competition);
  checkSlug(slug);
  const label = field(input.label, 40);
  if (typeof isCurrent !== "boolean" || typeof isPublished !== "boolean") {
    catalogError("Invalid season status.", "สถานะฤดูกาลไม่ถูกต้อง");
  }
  const legacy = isFixtureStandingsSeason(competition, slug);
  await transactionDb.transaction(async (tx) => {
    const parent = await lockCompetition(tx, competition);
    const match = and(
      eq(standingsSeasons.competitionId, parent.id),
      eq(standingsSeasons.slug, slug),
    );
    const [before] = await tx.select().from(standingsSeasons).where(match);
    if (create && before)
      catalogError(
        "This season slug already exists.",
        "รหัสฤดูกาลนี้มีอยู่แล้ว",
      );
    if (!create && !before) catalogError("Season not found.", "ไม่พบฤดูกาล");
    if (
      (!isPublished && (isCurrent || legacy)) ||
      (isPublished && !legacy && !before?.snapshot)
    ) {
      catalogError(
        "Current seasons must be public. Import a table before publishing.",
        "ฤดูกาลปัจจุบันต้องเผยแพร่ และต้องนำเข้าตารางคะแนนก่อนเผยแพร่",
      );
    }
    if (
      competition === DEFAULT_STANDINGS_COMPETITION &&
      before?.isCurrent &&
      !isCurrent
    ) {
      catalogError(
        "Set another Thai League 1 season as current first.",
        "กรุณากำหนดฤดูกาลไทยลีก 1 ฤดูกาลอื่นเป็นฤดูกาลปัจจุบันก่อน",
      );
    }
    const values = { label, isCurrent, isPublished };
    const now = new Date();
    const [oldCurrent] =
      isCurrent && !before?.isCurrent
        ? await tx
            .update(standingsSeasons)
            .set({ isCurrent: false, updatedAt: now })
            .where(
              and(
                eq(standingsSeasons.competitionId, parent.id),
                eq(standingsSeasons.isCurrent, true),
              ),
            )
            .returning({ slug: standingsSeasons.slug })
        : [];
    const [row] = before
      ? await tx
          .update(standingsSeasons)
          .set({ ...values, updatedAt: now })
          .where(match)
          .returning({ id: standingsSeasons.id })
      : await tx
          .insert(standingsSeasons)
          .values({ ...values, slug, competitionId: parent.id })
          .returning({ id: standingsSeasons.id });
    await tx.insert(fantasyAdminAuditLog).values({
      action: create ? "create_standings_season" : "update_standings_season",
      entityType: "standings_season",
      entityId: row.id,
      changedBy,
      before: before
        ? {
            competition,
            slug,
            label: before.label,
            isCurrent: before.isCurrent,
            isPublished: before.isPublished,
          }
        : null,
      after: {
        competition,
        slug,
        ...values,
        previousCurrent: oldCurrent?.slug,
      },
    });
  });
}

export async function importStandingsTable(input: {
  competition: string;
  season: string;
  sourceUrl: string;
  rawJson: string;
  expectedUpdatedAt: string | null;
  changedBy: string;
}) {
  const { competition, season, expectedUpdatedAt, changedBy } = input;
  checkSlug(competition);
  checkSlug(season);
  if (isFixtureStandingsSeason(competition, season))
    catalogError(
      "Use the Thai League table editor for this season.",
      "กรุณาใช้ตัวแก้ไขตารางคะแนนไทยลีกสำหรับฤดูกาลนี้",
    );
  const snapshot = parseStandingsSnapshot(input.rawJson);
  const sourceUrl = parseStandingsSourceUrl(input.sourceUrl);
  await transactionDb.transaction(async (tx) => {
    const parent = await lockCompetition(tx, competition);
    const match = and(
      eq(standingsSeasons.competitionId, parent.id),
      eq(standingsSeasons.slug, season),
    );
    const [before] = await tx.select().from(standingsSeasons).where(match);
    if (!before) catalogError("Season not found.", "ไม่พบฤดูกาล");
    if (
      (before.snapshotUpdatedAt?.toISOString() ?? null) !== expectedUpdatedAt
    ) {
      catalogError(
        "The table changed since you opened it. Reload before replacing it.",
        "ตารางคะแนนมีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่ก่อนบันทึก",
      );
    }
    const now = new Date(
      Math.max(Date.now(), (before.snapshotUpdatedAt?.getTime() ?? 0) + 1),
    );
    await tx
      .update(standingsSeasons)
      .set({
        snapshot,
        sourceUrl,
        snapshotUpdatedAt: now,
        updatedAt: now,
      })
      .where(match);
    await tx.insert(fantasyAdminAuditLog).values({
      action: "import_standings_snapshot",
      entityType: "standings_season",
      entityId: before.id,
      changedBy,
      before: before.snapshot
        ? { snapshot: before.snapshot, sourceUrl: before.sourceUrl }
        : null,
      after: { competition, season, snapshot, sourceUrl },
    });
  });
}
