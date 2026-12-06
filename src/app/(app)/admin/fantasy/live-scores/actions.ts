"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { transactionDb } from "@/db/transaction";
import { fantasyAdminAuditLog, liveScoreSettings } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/context";
import {
  defaultProviders,
  orderedProviders,
  type LiveProvider,
} from "@/lib/live-scores/sources";

export async function saveLiveScoreSettings(
  enabled: LiveProvider[],
  revision: number,
  rightsConfirmed = false,
): Promise<{ error?: "invalid" | "conflict" | "failed"; revision?: number }> {
  const { auditActor } = await requireAdmin();
  if (
    !Array.isArray(enabled) ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    return { error: "invalid" };
  const next = orderedProviders(enabled);
  if (next.length !== enabled.length) return { error: "invalid" };
  try {
    const result = await transactionDb.transaction(async (tx) => {
      const [before] = await tx.select().from(liveScoreSettings).for("update");
      if ((before?.revision ?? 0) !== revision) return "conflict";
      const current = before?.enabled ?? defaultProviders;
      const licensed = next.filter(
        (provider) =>
          !defaultProviders.includes(provider) && !current.includes(provider),
      );
      if (licensed.length && rightsConfirmed !== true) return "invalid";
      if (
        current.length === next.length &&
        current.every((key, index) => key === next[index])
      )
        return revision;
      const values = { enabled: next, revision: revision + 1 };
      const [after] = before
        ? await tx
            .update(liveScoreSettings)
            .set({ ...values, updatedAt: new Date() })
            .where(eq(liveScoreSettings.id, 1))
            .returning()
        : await tx
            .insert(liveScoreSettings)
            .values(values)
            .onConflictDoNothing()
            .returning();
      if (!after) return "conflict";
      await tx.insert(fantasyAdminAuditLog).values({
        action: "update_live_score_settings",
        entityType: "live_score_settings",
        changedBy: auditActor,
        before: { enabled: current, revision },
        after: { ...values, rightsConfirmedFor: licensed },
      });
      return after.revision;
    });
    if (typeof result !== "number") return { error: result };
    revalidatePath("/fixtures");
    revalidatePath("/thai-football");
    revalidatePath("/admin/fantasy/live-scores");
    return { revision: result };
  } catch {
    return { error: "failed" };
  }
}
