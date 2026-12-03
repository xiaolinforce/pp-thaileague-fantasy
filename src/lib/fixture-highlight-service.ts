import "server-only";

import { eq } from "drizzle-orm";
import { fantasyAdminAuditLog, fixtures } from "@/db/schema";
import type { FantasyTransaction } from "@/lib/fantasy/season-lock";
import { isPublicHttpUrl } from "@/lib/http-url";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/**
 * Sets or clears a Thai League fixture's highlights video link. The link is
 * presentation only and never affects results, statistics or Fantasy scores.
 */
export async function saveFixtureHighlight(
  formData: FormData,
  changedBy: string,
  db: FantasyTransaction,
) {
  const fixtureId = String(formData.get("fixtureId") ?? "");
  const raw = formData.get("highlightUrl");
  if (!uuid.test(fixtureId) || (raw !== null && typeof raw !== "string"))
    throw new Error("Fixture and highlights link are required.");
  const highlightUrl = raw?.trim() || null;
  if (
    highlightUrl &&
    (highlightUrl.length > 2048 || !isPublicHttpUrl(highlightUrl))
  )
    throw new Error("The highlights link must be an http(s) URL.");

  const [before] = await db
    .select({ highlightUrl: fixtures.highlightUrl })
    .from(fixtures)
    .where(eq(fixtures.id, fixtureId))
    .for("update");
  if (!before) throw new Error("Fixture was not found.");
  if (before.highlightUrl === highlightUrl) return;

  await db
    .update(fixtures)
    .set({ highlightUrl, updatedAt: new Date() })
    .where(eq(fixtures.id, fixtureId));
  await db.insert(fantasyAdminAuditLog).values({
    action: "update_fixture_highlight",
    entityType: "fixture",
    entityId: fixtureId,
    changedBy,
    before,
    after: { highlightUrl },
  });
}
