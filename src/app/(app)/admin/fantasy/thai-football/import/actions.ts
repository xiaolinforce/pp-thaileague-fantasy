"use server";

import { revalidatePath } from "next/cache";
import { transactionDb } from "@/db/transaction";
import { requireAdmin } from "@/lib/auth/context";
import {
  applyThaiFootballImportInTransaction,
  previewThaiFootballImportInTransaction,
} from "@/lib/thai-football-import-service";
import { thaiFootballImportMessages } from "@/lib/thai-football-import";

export async function previewThaiFootballImport(json: string) {
  await requireAdmin();
  return transactionDb.transaction((tx) =>
    previewThaiFootballImportInTransaction(tx, json),
  );
}

export async function applyThaiFootballImport(json: string, token: string) {
  const { auditActor } = await requireAdmin();
  const result = await transactionDb
    .transaction((tx) =>
      applyThaiFootballImportInTransaction(tx, json, token, auditActor),
    )
    .catch((error: unknown) => {
      const cause = error instanceof Error ? error.cause : null;
      if (
        typeof cause === "object" &&
        cause !== null &&
        "code" in cause &&
        cause.code === "55P03"
      )
        return { ok: false as const, error: thaiFootballImportMessages.failed };
      throw error;
    });
  if (result.ok) {
    revalidatePath("/thai-football");
    revalidatePath("/admin/fantasy/thai-football");
  }
  return result;
}
