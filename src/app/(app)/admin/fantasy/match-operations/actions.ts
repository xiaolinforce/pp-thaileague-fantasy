"use server";

import { refresh, updateTag } from "next/cache";
import { transactionDb } from "@/db/transaction";
import { requireAdmin } from "@/lib/auth/context";
import { parseFixtureScore } from "@/lib/fantasy/fixture-score";
import { publishFixtureScore } from "@/lib/fantasy/fixture-score-service";
import {
  applyMatchImport,
  MatchImportError,
  previewMatchImport,
} from "@/lib/fantasy/match-import-service";

const scoreErrors = {
  invalid: {
    th: "กรอกประตูทั้งสองทีมเป็นจำนวนเต็มตั้งแต่ 0 ถึง 120",
    en: "Enter a whole number from 0 to 120 for each team.",
  },
  unavailable: {
    th: "แมตช์นี้ลงสกอร์แยกไม่ได้แล้ว กรุณาตรวจสถานะแมตช์ล่าสุด",
    en: "This fixture is no longer eligible for score publication. Check its current status.",
  },
  stale: {
    th: "ข้อมูลแมตช์เปลี่ยนแล้ว กรุณาโหลดหน้าใหม่และตรวจสกอร์อีกครั้ง",
    en: "The fixture changed. Reload the page and review the score again.",
  },
};

export async function publishFixtureScoreAction(
  fixtureId: string,
  revision: string,
  formData: FormData,
) {
  const { auditActor } = await requireAdmin();
  const homeScore = parseFixtureScore(formData.get("homeScore"));
  const awayScore = parseFixtureScore(formData.get("awayScore"));
  if (homeScore === null || awayScore === null)
    return { ok: false as const, message: scoreErrors.invalid };
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(fixtureId))
    return { ok: false as const, message: scoreErrors.unavailable };

  const result = await transactionDb.transaction((tx) =>
    publishFixtureScore(
      tx,
      fixtureId,
      { homeScore, awayScore },
      revision,
      auditActor,
    ),
  );
  if (result === "unavailable" || result === "stale")
    return { ok: false as const, message: scoreErrors[result] };
  refreshMatchViews();
  return { ok: true as const };
}

function refreshMatchViews() {
  updateTag("competition-dataset");
  updateTag("fixtures-dataset");
  refresh();
}

export async function previewMatchAction(fixtureId: string, payload: string) {
  await requireAdmin();
  try {
    const preview = await transactionDb.transaction((tx) =>
      previewMatchImport(tx, fixtureId, payload),
    );
    return { ok: true as const, preview };
  } catch (error) {
    if (error instanceof MatchImportError)
      return {
        ok: false as const,
        message: { th: error.messageTh, en: error.message },
      };
    throw error;
  }
}

export async function applyMatchAction(
  fixtureId: string,
  payload: string,
  token: string,
) {
  const { auditActor } = await requireAdmin();
  try {
    const result = await transactionDb.transaction((tx) =>
      applyMatchImport(tx, fixtureId, payload, token, auditActor),
    );
    refreshMatchViews();
    return { ok: true as const, unchanged: result.unchanged };
  } catch (error) {
    if (error instanceof MatchImportError)
      return {
        ok: false as const,
        message: { th: error.messageTh, en: error.message },
      };
    throw error;
  }
}
