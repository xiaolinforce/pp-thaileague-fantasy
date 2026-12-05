"use server";

import { refresh, updateTag } from "next/cache";
import { transactionDb } from "@/db/transaction";
import { requireAdmin } from "@/lib/auth/context";
import {
  FixtureScheduleError,
  previewFixtureSchedule,
  saveFixtureSchedule,
  type FixtureScheduleInput,
} from "@/lib/fantasy/fixture-schedule-service";

export async function previewFixtureScheduleAction(
  fixtureId: string,
  input: FixtureScheduleInput,
) {
  await requireAdmin();
  try {
    const preview = await transactionDb.transaction((tx) =>
      previewFixtureSchedule(tx, fixtureId, input),
    );
    return { ok: true as const, preview };
  } catch (error) {
    if (error instanceof FixtureScheduleError)
      return { ok: false as const, message: error.localized };
    throw error;
  }
}

export async function saveFixtureScheduleAction(
  fixtureId: string,
  input: FixtureScheduleInput,
  revision: string,
) {
  const { auditActor } = await requireAdmin();
  try {
    await transactionDb.transaction((tx) =>
      saveFixtureSchedule(tx, fixtureId, input, revision, auditActor),
    );
    updateTag("fixtures-dataset");
    updateTag("competition-dataset");
    refresh();
    return { ok: true as const };
  } catch (error) {
    if (error instanceof FixtureScheduleError)
      return { ok: false as const, message: error.localized };
    throw error;
  }
}
