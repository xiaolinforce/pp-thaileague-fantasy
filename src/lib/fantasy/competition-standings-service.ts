import "server-only";

import { and, eq } from "drizzle-orm";
import {
  competitionEntries,
  competitionSeasons,
  competitionStandings,
  fantasyAdminAuditLog,
} from "@/db/schema";
import {
  deriveStanding,
  resolveStandingsZones,
  validateStandingsSubmission,
  type StandingZone,
  type StandingsSubmission,
} from "./competition-standings";
import type { FantasyTransaction } from "./season-lock";

export class StandingsSaveError extends Error {
  constructor(
    message: string,
    readonly messageTh: string,
  ) {
    super(message);
  }
}

function normalizeZones(zones: readonly StandingZone[]): StandingZone[] {
  return zones.map(({ positions, labelTh, labelEn, color }) => ({
    positions: [...positions].sort((a, b) => a - b),
    labelTh: labelTh.trim(),
    labelEn: labelEn.trim(),
    color,
  }));
}

/**
 * Publishes the season's standings and rank zones in one transaction. Positions
 * follow the submitted order; played and points are recomputed on the server.
 */
export async function saveCompetitionStandings(
  tx: FantasyTransaction,
  {
    seasonId,
    submission,
    expectedUpdatedAt,
    reason,
    changedBy,
  }: {
    seasonId: string;
    submission: StandingsSubmission;
    /** Last save time the editor loaded; null when it loaded an empty table. */
    expectedUpdatedAt: string | null;
    reason: string | null;
    changedBy: string;
  },
) {
  const [zoneSettings] = await tx
    .select({
      standingsZones: competitionSeasons.standingsZones,
      continentalPlaces: competitionSeasons.continentalPlaces,
      relegationPlaces: competitionSeasons.relegationPlaces,
    })
    .from(competitionSeasons)
    .where(eq(competitionSeasons.id, seasonId))
    .for("update");
  if (!zoneSettings) throw new Error("Competition season was not found.");

  const [entries, before] = await Promise.all([
    tx
      .select({ id: competitionEntries.id })
      .from(competitionEntries)
      .where(
        and(
          eq(competitionEntries.competitionSeasonId, seasonId),
          eq(competitionEntries.isActive, true),
        ),
      ),
    tx
      .select()
      .from(competitionStandings)
      .where(eq(competitionStandings.competitionSeasonId, seasonId)),
  ]);

  const lastSaved = before.reduce<Date | null>(
    (max, row) => (!max || row.updatedAt > max ? row.updatedAt : max),
    null,
  );
  if ((lastSaved?.toISOString() ?? null) !== expectedUpdatedAt)
    throw new StandingsSaveError(
      "The table changed in another window. Reload it before saving again.",
      "ตารางคะแนนถูกแก้ไขจากหน้าต่างอื่นแล้ว กรุณาโหลดหน้าใหม่ก่อนบันทึก",
    );

  const problem = validateStandingsSubmission(
    submission,
    entries.map((entry) => entry.id),
  );
  if (problem) throw new StandingsSaveError(problem.en, problem.th);

  const now = new Date(Math.max(Date.now(), (lastSaved?.getTime() ?? 0) + 1));
  const values = submission.rows.map((row, index) => {
    const derived = deriveStanding(row);
    return {
      competitionSeasonId: seasonId,
      competitionEntryId: row.entryId,
      position: index + 1,
      played: derived.played,
      won: row.won,
      drawn: row.drawn,
      lost: row.lost,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      pointsAdjustment: row.pointsAdjustment,
      points: derived.points,
      throughMatchweek: submission.throughMatchweek,
      updatedBy: changedBy,
      createdAt: now,
      updatedAt: now,
    };
  });

  const summary = (
    rows: Array<{
      competitionEntryId: string;
      position: number;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      goalsFor: number;
      goalsAgainst: number;
      pointsAdjustment: number;
      points: number;
      throughMatchweek: number | null;
    }>,
  ) => ({
    throughMatchweek: rows[0]?.throughMatchweek ?? null,
    rows: [...rows]
      .sort((a, b) => a.position - b.position)
      .map((row) => ({
        entryId: row.competitionEntryId,
        position: row.position,
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        goalsFor: row.goalsFor,
        goalsAgainst: row.goalsAgainst,
        pointsAdjustment: row.pointsAdjustment,
        points: row.points,
      })),
  });
  const beforeSummary = summary(before);
  const afterSummary = summary(values);
  const tableChanged =
    JSON.stringify(beforeSummary) !== JSON.stringify(afterSummary);
  // JSONB can return object keys in a different order from the client payload.
  const oldZones = normalizeZones(
    resolveStandingsZones(
      zoneSettings,
      beforeSummary.rows.at(-1)?.position ?? entries.length,
    ),
  );
  const zones = normalizeZones(submission.zones);
  const zonesChanged = JSON.stringify(oldZones) !== JSON.stringify(zones);
  if (!tableChanged && !zonesChanged) return { unchanged: true as const };

  if (zonesChanged) {
    await tx
      .update(competitionSeasons)
      .set({ standingsZones: zones, updatedAt: now })
      .where(eq(competitionSeasons.id, seasonId));
  }
  const standingsForSeason = eq(
    competitionStandings.competitionSeasonId,
    seasonId,
  );
  if (tableChanged) {
    await tx.delete(competitionStandings).where(standingsForSeason);
    if (values.length > 0) await tx.insert(competitionStandings).values(values);
  } else {
    await tx
      .update(competitionStandings)
      .set({ updatedAt: now, updatedBy: changedBy })
      .where(standingsForSeason);
  }
  const previous = new Map(
    beforeSummary.rows.map((row) => [row.entryId, JSON.stringify(row)]),
  );
  const changedClubs = afterSummary.rows.filter(
    (row) => previous.get(row.entryId) !== JSON.stringify(row),
  ).length;
  await tx.insert(fantasyAdminAuditLog).values({
    action: before.length
      ? "update_competition_standings"
      : "create_competition_standings",
    entityType: "competition_standings",
    entityId: seasonId,
    reason,
    changedBy,
    before: { ...beforeSummary, zones: oldZones },
    after: { ...afterSummary, zones, changedClubs },
  });
  return { unchanged: false as const, updatedAt: now.toISOString() };
}
