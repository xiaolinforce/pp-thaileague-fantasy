import "server-only";

import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  competitionEntries,
  competitionSeasons,
  fantasyAdminAuditLog,
  standingsCompetitions,
  standingsSeasons,
} from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import type { LocalizedText } from "@/lib/competition-types";
import {
  deriveStanding,
  STANDING_LIMITS,
  validateStandingsZones,
} from "@/lib/fantasy/competition-standings";
import type { FantasyTransaction } from "@/lib/fantasy/season-lock";
import {
  parseStandingsSnapshot,
  standingsSnapshotRowId,
  STANDINGS_SLUG_PATTERN,
  StandingsCatalogError,
  type StandingsEditorTable,
  type StandingsSnapshot,
} from "@/lib/standings-snapshot";

function catalogError(en: string, th: string): never {
  throw new StandingsCatalogError(en, th);
}

function field(value: unknown, max: number) {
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

async function lockFeaturedSeason(tx: FantasyTransaction) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('public-standings-featured-season'))`,
  );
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
  await transactionDb.transaction(async (tx) => {
    await lockFeaturedSeason(tx);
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
    if (!isPublished && before?.isFeatured) {
      catalogError(
        "Set another season as the default before unpublishing this season.",
        "กรุณาตั้งฤดูกาลอื่นเป็นค่าเริ่มต้นก่อนยกเลิกการเผยแพร่ฤดูกาลนี้",
      );
    }
    if ((!isPublished && isCurrent) || (isPublished && !before?.snapshot)) {
      catalogError(
        "Current seasons must be public. Save a table before publishing.",
        "ฤดูกาลปัจจุบันต้องเผยแพร่ และต้องบันทึกตารางคะแนนก่อนเผยแพร่",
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

export async function setFeaturedStandingsSeason(input: {
  competition: string;
  season: string;
  changedBy: string;
}) {
  const { competition, season, changedBy } = input;
  checkSlug(competition);
  checkSlug(season);
  await transactionDb.transaction(async (tx) => {
    await lockFeaturedSeason(tx);
    const parent = await lockCompetition(tx, competition);
    const [selected] = await tx
      .select({
        id: standingsSeasons.id,
        isPublished: standingsSeasons.isPublished,
        isFeatured: standingsSeasons.isFeatured,
      })
      .from(standingsSeasons)
      .where(
        and(
          eq(standingsSeasons.competitionId, parent.id),
          eq(standingsSeasons.slug, season),
        ),
      );
    if (!selected) catalogError("Season not found.", "ไม่พบฤดูกาล");
    if (!selected.isPublished) {
      catalogError(
        "Publish this season before setting it as the default.",
        "กรุณาเผยแพร่ฤดูกาลนี้ก่อนตั้งเป็นค่าเริ่มต้น",
      );
    }
    if (selected.isFeatured) return;

    const [previous] = await tx
      .select({
        competition: standingsCompetitions.slug,
        season: standingsSeasons.slug,
      })
      .from(standingsSeasons)
      .innerJoin(
        standingsCompetitions,
        eq(standingsSeasons.competitionId, standingsCompetitions.id),
      )
      .where(eq(standingsSeasons.isFeatured, true));
    const updatedAt = new Date();
    await tx
      .update(standingsSeasons)
      .set({ isFeatured: false, updatedAt })
      .where(eq(standingsSeasons.isFeatured, true));
    await tx
      .update(standingsSeasons)
      .set({ isFeatured: true, updatedAt })
      .where(eq(standingsSeasons.id, selected.id));
    await tx.insert(fantasyAdminAuditLog).values({
      action: "feature_standings_season",
      entityType: "standings_season",
      entityId: selected.id,
      changedBy,
      before: previous ?? null,
      after: { competition, season },
    });
  });
}

type SnapshotGroup = StandingsSnapshot["groups"][number];
type SnapshotRow = SnapshotGroup["rows"][number];

function clubKey(name: LocalizedText) {
  return name.en.normalize("NFKC").toLowerCase();
}

function wholeNumber(value: number, min: number, max: number) {
  return Number.isInteger(value) && value >= min && value <= max;
}

const fixtureIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function invalidFixture(): never {
  return catalogError(
    "A linked team does not belong to the selected fixture season.",
    "ทีมที่เชื่อมโยงไม่อยู่ในฤดูกาลแข่งขันที่เลือก",
  );
}

function fixtureId(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !fixtureIdPattern.test(value)) {
    invalidFixture();
  }
  return value.toLowerCase();
}

function normalizeEditorTables(
  tables: StandingsEditorTable[],
  before: StandingsSnapshot | null,
): StandingsSnapshot | null {
  if (!Array.isArray(tables)) {
    catalogError("Enter the standings tables.", "กรุณากรอกตารางคะแนน");
  }
  if (tables.length === 0) return null;

  const ids = new Set<string>();
  const previousTables = new Map(
    before?.groups.map((table) => [table.id, table]),
  );
  return {
    groups: tables.map((table, tableIndex) => {
      const tableNumber = tableIndex + 1;
      if (
        typeof table?.id !== "string" ||
        table.id.length > 64 ||
        !STANDINGS_SLUG_PATTERN.test(table.id) ||
        ids.has(table.id)
      ) {
        catalogError(
          `Enter a unique table ID for table ${tableNumber}.`,
          `กรุณาใช้รหัสตารางที่ไม่ซ้ำสำหรับตารางที่ ${tableNumber}`,
        );
      }
      ids.add(table.id);
      const name =
        table.name === null && tables.length === 1
          ? null
          : { th: field(table.name?.th, 120), en: field(table.name?.en, 120) };
      if (!Array.isArray(table.rows) || table.rows.length === 0) {
        catalogError(
          `Add at least one team to table ${tableNumber}.`,
          `กรุณาเพิ่มอย่างน้อยหนึ่งทีมในตารางที่ ${tableNumber}`,
        );
      }
      if (
        table.throughMatchweek !== null &&
        !wholeNumber(table.throughMatchweek, 1, STANDING_LIMITS.matchweek)
      ) {
        catalogError(
          `Enter a matchweek from 1 to ${STANDING_LIMITS.matchweek} or leave it blank in table ${tableNumber}.`,
          `กรุณาระบุนัดล่าสุดเป็นเลข 1–${STANDING_LIMITS.matchweek} หรือเว้นว่างในตารางที่ ${tableNumber}`,
        );
      }
      const zoneError = validateStandingsZones(table.zones, table.rows.length);
      if (zoneError) catalogError(zoneError.en, zoneError.th);
      const zones = table.zones.map(
        ({ positions, color, labelTh, labelEn }) => ({
          positions: [...positions].sort((a, b) => a - b),
          color,
          labelTh: labelTh.trim(),
          labelEn: labelEn.trim(),
        }),
      );
      const previousRows = new Map(
        previousTables
          .get(table.id)
          ?.rows.map((row, index) => [standingsSnapshotRowId(row, index), row]),
      );
      const rowIds = new Set<string>();
      const teamNames = new Set<string>();
      const fixtureSeasonId = fixtureId(table.fixtureSeasonId);
      const rows = table.rows.map((row, rowIndex): SnapshotRow => {
        const invalidRow = () =>
          catalogError(
            `Check the team and totals at rank ${rowIndex + 1} in table ${tableNumber}.`,
            `กรุณาตรวจทีมและตัวเลขที่อันดับ ${rowIndex + 1} ในตารางที่ ${tableNumber}`,
          );
        if (
          typeof row?.id !== "string" ||
          row.id.trim() !== row.id ||
          row.id.length === 0 ||
          row.id.length > 80 ||
          rowIds.has(row.id)
        ) {
          return invalidRow();
        }
        rowIds.add(row.id);
        const name = {
          th: field(row.name?.th, 120),
          en: field(row.name?.en, 120),
        };
        const key = clubKey(name);
        if (teamNames.has(key)) return invalidRow();
        teamNames.add(key);

        const saved = previousRows.get(row.id);
        const { won, drawn, lost, goalsFor, goalsAgainst, pointsAdjustment } =
          row;
        const totalsUnchanged =
          saved &&
          won === saved.won &&
          drawn === saved.drawn &&
          lost === saved.lost;
        const goalsForValid =
          (saved && goalsFor === saved.goalsFor) ||
          wholeNumber(goalsFor, 0, STANDING_LIMITS.goals);
        const goalsAgainstValid =
          (saved && goalsAgainst === saved.goalsAgainst) ||
          wholeNumber(goalsAgainst, 0, STANDING_LIMITS.goals);
        const savedAdjustment = saved
          ? saved.points - saved.won * 3 - saved.drawn
          : null;
        const adjustmentValid =
          (saved && pointsAdjustment === savedAdjustment) ||
          wholeNumber(
            pointsAdjustment,
            -STANDING_LIMITS.adjustment,
            STANDING_LIMITS.adjustment,
          );
        if (
          (!totalsUnchanged &&
            (![won, drawn, lost].every((value) =>
              wholeNumber(value, 0, STANDING_LIMITS.matches),
            ) ||
              won + drawn + lost > STANDING_LIMITS.matches)) ||
          !goalsForValid ||
          !goalsAgainstValid ||
          !adjustmentValid
        ) {
          return invalidRow();
        }

        const abbreviation =
          row.abbreviation === "" || row.abbreviation === undefined
            ? undefined
            : field(row.abbreviation, 24);
        const entryId = fixtureId(row.entryId);
        return {
          id: row.id,
          name,
          ...(entryId ? { entryId } : {}),
          ...(abbreviation ? { abbreviation } : {}),
          played: won + drawn + lost,
          won,
          drawn,
          lost,
          goalsFor,
          goalsAgainst,
          points: deriveStanding(row).points,
        };
      });
      return {
        id: table.id,
        name,
        ...(fixtureSeasonId ? { fixtureSeasonId } : {}),
        throughMatchweek: table.throughMatchweek,
        zones,
        rows,
      };
    }),
  };
}

async function validateFixtureLinks(
  tx: FantasyTransaction,
  snapshot: StandingsSnapshot | null,
) {
  const groups = snapshot?.groups ?? [];
  const seasonIds = new Set<string>();
  const entryIds = new Set<string>();
  for (const table of groups) {
    const linked = new Set<string>();
    if (table.fixtureSeasonId !== undefined) {
      if (
        typeof table.fixtureSeasonId !== "string" ||
        !fixtureIdPattern.test(table.fixtureSeasonId)
      ) {
        invalidFixture();
      }
      seasonIds.add(table.fixtureSeasonId);
    }
    for (const { entryId } of table.rows) {
      if (entryId === undefined) continue;
      if (
        !table.fixtureSeasonId ||
        typeof entryId !== "string" ||
        !fixtureIdPattern.test(entryId) ||
        linked.has(entryId)
      ) {
        invalidFixture();
      }
      linked.add(entryId);
      entryIds.add(entryId);
    }
  }
  if (!seasonIds.size) return;

  const seasons = await tx
    .select({ id: competitionSeasons.id })
    .from(competitionSeasons)
    .where(inArray(competitionSeasons.id, [...seasonIds]))
    .for("share");
  if (seasons.length !== seasonIds.size) invalidFixture();
  if (!entryIds.size) return;
  const entries = await tx
    .select({
      id: competitionEntries.id,
      seasonId: competitionEntries.competitionSeasonId,
    })
    .from(competitionEntries)
    .where(inArray(competitionEntries.id, [...entryIds]))
    .for("share");
  const seasonByEntry = new Map(
    entries.map(({ id, seasonId }) => [id, seasonId]),
  );
  for (const table of groups) {
    for (const { entryId } of table.rows) {
      if (
        entryId !== undefined &&
        seasonByEntry.get(entryId) !== table.fixtureSeasonId
      ) {
        invalidFixture();
      }
    }
  }
}

function preserveImportedTableSettings(
  imported: StandingsSnapshot,
  before: StandingsSnapshot | null,
): StandingsSnapshot {
  const priorTables = new Map(before?.groups.map((group) => [group.id, group]));
  return {
    groups: imported.groups.map((group) => {
      const prior = priorTables.get(group.id);
      const zoneError = validateStandingsZones(
        prior?.zones ?? [],
        group.rows.length,
      );
      if (zoneError) catalogError(zoneError.en, zoneError.th);
      const previousRows = new Map(
        prior?.rows.map((row, index) => [
          clubKey(row.name),
          { id: standingsSnapshotRowId(row, index), entryId: row.entryId },
        ]),
      );
      const rows = group.rows.map((row) => {
        const previous = previousRows.get(clubKey(row.name));
        return {
          ...row,
          id: previous?.id ?? randomUUID(),
          ...(previous?.entryId ? { entryId: previous.entryId } : {}),
        };
      });
      return {
        ...group,
        name: group.name ?? prior?.name ?? null,
        ...(prior?.fixtureSeasonId
          ? { fixtureSeasonId: prior.fixtureSeasonId }
          : {}),
        ...(prior?.throughMatchweek !== undefined
          ? { throughMatchweek: prior.throughMatchweek }
          : {}),
        ...(prior?.zones ? { zones: prior.zones } : {}),
        rows,
      };
    }),
  };
}

type SaveStandingsTarget = {
  competition: string;
  season: string;
  expectedRevision: string | null;
  changedBy: string;
};

async function writeStandingsSnapshot(
  input: SaveStandingsTarget,
  prepare: (before: StandingsSnapshot | null) => StandingsSnapshot | null,
  action: string,
  reason: string | null = null,
) {
  const { competition, season, expectedRevision, changedBy } = input;
  checkSlug(competition);
  checkSlug(season);
  return transactionDb.transaction(async (tx) => {
    const parent = await lockCompetition(tx, competition);
    const match = and(
      eq(standingsSeasons.competitionId, parent.id),
      eq(standingsSeasons.slug, season),
    );
    const [before] = await tx.select().from(standingsSeasons).where(match);
    if (!before) catalogError("Season not found.", "ไม่พบฤดูกาล");
    if (before.snapshotRevision !== expectedRevision) {
      catalogError(
        "The table changed since you opened it. Reload before replacing it.",
        "ตารางคะแนนมีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่ก่อนบันทึก",
      );
    }
    const snapshot = prepare(before.snapshot);
    if (!snapshot && before.isPublished) {
      catalogError(
        "A published season must have at least one table.",
        "ฤดูกาลที่เผยแพร่ต้องมีตารางคะแนนอย่างน้อยหนึ่งตาราง",
      );
    }
    await validateFixtureLinks(tx, snapshot);
    if (isDeepStrictEqual(snapshot, before.snapshot))
      return before.snapshotRevision;
    const revision = snapshot ? randomUUID() : null;
    await tx
      .update(standingsSeasons)
      .set({ snapshot, snapshotRevision: revision })
      .where(match);
    await tx.insert(fantasyAdminAuditLog).values({
      action,
      entityType: "standings_season",
      entityId: before.id,
      changedBy,
      reason,
      before: before.snapshot ? { snapshot: before.snapshot } : null,
      after: { competition, season, snapshot },
    });
    return revision;
  });
}

export async function saveSeasonStandings(
  input: SaveStandingsTarget & {
    tables: StandingsEditorTable[];
    reason?: string;
  },
) {
  const reason =
    typeof input.reason === "string"
      ? input.reason.trim().slice(0, 500) || null
      : null;
  return writeStandingsSnapshot(
    input,
    (before) => normalizeEditorTables(input.tables, before),
    "update_standings_tables",
    reason,
  );
}

export async function importStandingsTable(
  input: SaveStandingsTarget & { rawJson: string },
) {
  const imported = parseStandingsSnapshot(input.rawJson);
  return writeStandingsSnapshot(
    input,
    (before) => preserveImportedTableSettings(imported, before),
    "import_standings_snapshot",
  );
}
