"use server";

import { asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { transactionDb } from "@/db/transaction";
import {
  fantasyAdminAuditLog,
  thaiFootballExternalTeams,
  thaiFootballMatches,
} from "@/db/schema";
import { getThaiLeagueClubOptions } from "@/data/thai-football";
import { requireAdmin } from "@/lib/auth/context";
import {
  MatchInputError,
  externalTeamChanged,
  externalTeamConflict,
  parseExternalTeamShortNames,
  parseThaiFootballForm,
  requireExternalTeamShortNames,
  thaiFootballTeamSides,
  validMatchUuid,
} from "@/lib/thai-football-form";

type CalendarTransaction = Parameters<
  Parameters<typeof transactionDb.transaction>[0]
>[0];
type Team = typeof thaiFootballExternalTeams.$inferSelect;

async function recordTeamChange(
  tx: CalendarTransaction,
  before: Team | null,
  after: Team,
  auditActor: string,
) {
  await tx.insert(fantasyAdminAuditLog).values({
    action: before
      ? "update_thai_football_external_team"
      : "create_thai_football_external_team",
    entityType: "thai_football_external_team",
    entityId: after.id,
    changedBy: auditActor,
    before,
    after,
  });
}

async function saveExternalTeamLinks(
  tx: CalendarTransaction,
  values: ReturnType<typeof parseThaiFootballForm>,
  before: typeof thaiFootballMatches.$inferSelect | undefined,
  form: FormData,
  auditActor: string,
) {
  const table = thaiFootballExternalTeams;
  const ids = [values.homeExternalTeamId, values.awayExternalTeamId].filter(
    (id): id is string => id !== null,
  );
  const selected = ids.length
    ? await tx
        .select()
        .from(table)
        .where(inArray(table.id, ids))
        .orderBy(asc(table.id))
        .for("update")
    : [];

  for (const side of thaiFootballTeamSides) {
    if (values[`${side}ClubId`]) continue;

    const id = values[`${side}ExternalTeamId`];
    const kind = values[`${side}Kind`];
    const countryCode = values[`${side}CountryCode`];
    const shortNames = parseExternalTeamShortNames(form, side);
    const nameTh = values[`${side}Name`];
    const nameEn = values[`${side}NameEn`];
    if (id) {
      const team = selected.find((candidate) => candidate.id === id);
      if (!team || team.kind !== kind || team.countryCode !== countryCode)
        throw new MatchInputError(externalTeamChanged);

      if (!values[`${side}Name`] && !values[`${side}NameEn`]) {
        values[`${side}Name`] = team.nameTh;
        values[`${side}NameEn`] = team.nameEn;
      }
      if (shortNames.submitted) {
        if (team.revision !== shortNames.revision)
          throw new MatchInputError(externalTeamChanged);
        const { shortNameTh, shortNameEn } =
          requireExternalTeamShortNames(shortNames);
        if (
          team.shortNameTh === shortNameTh &&
          team.shortNameEn === shortNameEn
        )
          continue;
        const [after] = await tx
          .update(table)
          .set({
            shortNameTh,
            shortNameEn,
            revision: team.revision + 1,
            updatedAt: new Date(),
          })
          .where(eq(table.id, team.id))
          .returning();
        await recordTeamChange(tx, team, after, auditActor);
      } else {
        requireExternalTeamShortNames(team);
      }
    } else {
      const unchangedLegacySide =
        before &&
        !before[`${side}ExternalTeamId`] &&
        !before[`${side}ClubId`] &&
        nameTh === (before[`${side}Name`]?.trim() || null) &&
        nameEn === (before[`${side}NameEn`]?.trim() || null) &&
        kind === before[`${side}Kind`] &&
        countryCode === before[`${side}CountryCode`];
      if (
        unchangedLegacySide &&
        !shortNames.shortNameTh &&
        !shortNames.shortNameEn
      )
        continue;
      const [team] = await tx
        .insert(table)
        .values({
          kind,
          countryCode,
          nameTh,
          nameEn,
          ...requireExternalTeamShortNames(shortNames),
        })
        .onConflictDoNothing()
        .returning();
      if (!team) throw new MatchInputError(externalTeamConflict);
      values[`${side}ExternalTeamId`] = team.id;
      await recordTeamChange(tx, null, team, auditActor);
    }
  }
}

export async function saveThaiFootballMatch(
  id: string,
  revision: number | null,
  form: FormData,
): Promise<{ error: string }> {
  const { auditActor } = await requireAdmin();
  let month: string;
  try {
    if (!validMatchUuid(id))
      throw new MatchInputError("ไม่พบแมตช์ที่ต้องการแก้ไข");
    const values = parseThaiFootballForm(form);
    await transactionDb.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(thaiFootballMatches)
        .where(eq(thaiFootballMatches.id, id))
        .for("update");
      if (revision === null && before) return;
      if (revision !== null && before?.revision !== revision)
        throw new MatchInputError(
          "แมตช์นี้ถูกแก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก",
        );

      const linkedClubIds = [values.homeClubId, values.awayClubId].filter(
        Boolean,
      );
      if (linkedClubIds.length) {
        const options = await getThaiLeagueClubOptions(tx);
        if (linkedClubIds.some((id) => !options.some((club) => club.id === id)))
          throw new MatchInputError(
            "กรุณาตรวจสอบชื่อทีม ประเภททีม ประเทศ และสโมสรไทยลีก",
          );
      }
      await saveExternalTeamLinks(tx, values, before, form, auditActor);

      const [after] = before
        ? await tx
            .update(thaiFootballMatches)
            .set({
              ...values,
              revision: before.revision + 1,
              updatedAt: new Date(),
            })
            .where(eq(thaiFootballMatches.id, id))
            .returning()
        : await tx
            .insert(thaiFootballMatches)
            .values({ id, ...values })
            .onConflictDoNothing({ target: thaiFootballMatches.id })
            .returning();
      if (!after)
        throw new MatchInputError(
          "แมตช์นี้ถูกแก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก",
        );
      await tx.insert(fantasyAdminAuditLog).values({
        action: before
          ? "update_thai_football_match"
          : "create_thai_football_match",
        entityType: "thai_football_match",
        entityId: id,
        changedBy: auditActor,
        before: before ?? null,
        after,
      });
    });
    month = values.matchDate.slice(0, 7);
  } catch (error) {
    if (error instanceof MatchInputError) return { error: error.message };
    throw error;
  }
  revalidatePath("/thai-football");
  revalidatePath("/admin/fantasy/thai-football");
  redirect(`/admin/fantasy/thai-football?month=${month}&match=${id}&saved=1`);
}
