"use server";

import { eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import {
  clubs,
  fantasyAdminAuditLog,
  liveScoreTeamAliases,
  thaiFootballExternalTeams,
} from "@/db/schema";
import { transactionDb } from "@/db/transaction";
import { requireAdmin } from "@/lib/auth/context";
import { liveProviders } from "@/lib/live-scores/sources";
import { normalizeLiveTeamName } from "@/lib/live-scores/team-identity";
import {
  teamAliasAuditAction,
  teamAliasEntityType,
  teamAliasesPath,
} from "./copy";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function hasUniqueViolation(error: unknown): boolean {
  return !!(
    error &&
    typeof error === "object" &&
    (("code" in error && error.code === "23505") ||
      ("cause" in error && hasUniqueViolation(error.cause)))
  );
}

type Result =
  | { ok: true }
  | { ok: false; error: "invalid" | "conflict" | "duplicate" | "failed" };

export async function saveLiveScoreTeamAlias(
  id: string | null,
  revision: number,
  data: FormData,
): Promise<Result> {
  const { auditActor } = await requireAdmin();
  if (
    !(data instanceof FormData) ||
    (id !== null && (typeof id !== "string" || !uuid.test(id))) ||
    !Number.isSafeInteger(revision) ||
    (id === null ? revision !== 0 : revision < 1)
  )
    return { ok: false, error: "invalid" };

  const provider = liveProviders.find(
    (source) => source === text(data, "provider"),
  );
  const team = /^(club|external):(.+)$/.exec(text(data, "team"));
  const name = text(data, "name");
  const providerTeamId = text(data, "providerTeamId") || null;
  const lookupSlug = text(data, "lookupSlug") || null;
  if (
    !provider ||
    !team ||
    !uuid.test(team[2]) ||
    !name ||
    name.length > 160 ||
    /[\p{Cc}\p{Cf}]/u.test(name) ||
    (providerTeamId !== null &&
      !/^[A-Za-z0-9_-]{1,80}$/.test(providerTeamId)) ||
    (lookupSlug !== null &&
      (provider !== "sportscore" ||
        lookupSlug.length > 120 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(lookupSlug)))
  )
    return { ok: false, error: "invalid" };

  const normalizedName = normalizeLiveTeamName(provider, name);
  if (!normalizedName || normalizedName.length > 160)
    return { ok: false, error: "invalid" };
  const clubId = team[1] === "club" ? team[2] : null;
  const externalTeamId = team[1] === "external" ? team[2] : null;
  const values = {
    provider,
    clubId,
    externalTeamId,
    name,
    normalizedName,
    providerTeamId,
    lookupSlug,
  };

  try {
    const result = await transactionDb.transaction<Result>(async (tx) => {
      const [before] = id
        ? await tx
            .select()
            .from(liveScoreTeamAliases)
            .where(eq(liveScoreTeamAliases.id, id))
            .for("update")
        : [];
      if (id && before?.revision !== revision)
        return { ok: false, error: "conflict" };

      async function getTeamNames(
        clubId: string | null,
        externalTeamId: string | null,
      ) {
        const [target] = clubId
          ? await tx
              .select({ th: clubs.nameTh, en: clubs.nameEn })
              .from(clubs)
              .where(eq(clubs.id, clubId))
          : externalTeamId
            ? await tx
                .select({
                  th: thaiFootballExternalTeams.nameTh,
                  en: thaiFootballExternalTeams.nameEn,
                })
                .from(thaiFootballExternalTeams)
                .where(eq(thaiFootballExternalTeams.id, externalTeamId))
            : [];
        return target;
      }

      const teamNames = await getTeamNames(clubId, externalTeamId);
      if (!teamNames) return { ok: false, error: "invalid" };
      if (
        before &&
        Object.entries(values).every(
          ([key, value]) => before[key as keyof typeof values] === value,
        )
      )
        return { ok: true };

      const [after] = id
        ? await tx
            .update(liveScoreTeamAliases)
            .set({ ...values, revision: revision + 1, updatedAt: new Date() })
            .where(eq(liveScoreTeamAliases.id, id))
            .returning()
        : await tx
            .insert(liveScoreTeamAliases)
            .values(values)
            .onConflictDoNothing()
            .returning();
      if (!after) return { ok: false, error: "duplicate" };
      const previousTeam =
        before &&
        (before.clubId !== clubId || before.externalTeamId !== externalTeamId)
          ? await getTeamNames(before.clubId, before.externalTeamId)
          : teamNames;

      await tx.insert(fantasyAdminAuditLog).values({
        action: teamAliasAuditAction,
        entityType: teamAliasEntityType,
        entityId: after.id,
        changedBy: auditActor,
        before: before ? { ...before, team: previousTeam } : null,
        after: { ...after, team: teamNames },
      });
      return { ok: true };
    });
    if (result.ok) {
      updateTag("live-score-team-aliases");
      revalidatePath("/");
      revalidatePath("/fixtures");
      revalidatePath("/thai-football");
      revalidatePath(teamAliasesPath);
    } else if (result.error === "conflict") {
      revalidatePath(teamAliasesPath);
    }
    return result;
  } catch (error) {
    return {
      ok: false,
      error: hasUniqueViolation(error) ? "duplicate" : "failed",
    };
  }
}
