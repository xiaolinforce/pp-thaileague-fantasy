"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { transactionDb } from "@/db/transaction";
import { fantasyAdminAuditLog, thaiFootballMatches } from "@/db/schema";
import { getThaiLeagueClubOptions } from "@/data/thai-football";
import { requireAdmin } from "@/lib/auth/context";
import {
  MatchInputError,
  parseThaiFootballForm,
  validMatchUuid,
} from "@/lib/thai-football-form";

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
    const linkedClubIds = [values.homeClubId, values.awayClubId].filter(
      Boolean,
    );
    if (linkedClubIds.length) {
      const options = await getThaiLeagueClubOptions();
      if (
        linkedClubIds.some(
          (clubId) => !options.some((club) => club.id === clubId),
        )
      )
        throw new MatchInputError(
          "กรุณาตรวจสอบชื่อทีม ประเภททีม ประเทศ และสโมสรไทยลีก",
        );
    }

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
      if (!after) return;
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
