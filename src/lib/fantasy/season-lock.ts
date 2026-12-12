import "server-only";

import { eq } from "drizzle-orm";
import { fantasyGameweeks, fantasySeasons } from "@/db/schema";
import type { transactionDb } from "@/db/transaction";
import { canManageSeason } from "./gameweek-context";

export type FantasyTransaction = Parameters<
  Parameters<typeof transactionDb.transaction>[0]
>[0];

// Always acquire this before Gameweek, selection, team, or score locks.
// Saves share the season lock; lifecycle, classifications and scoring take it exclusively.
export async function lockFantasySeason(
  tx: Pick<FantasyTransaction, "select">,
  seasonId: string,
  mode: "share" | "update" = "update",
) {
  const [season] = await tx
    .select()
    .from(fantasySeasons)
    .where(eq(fantasySeasons.id, seasonId))
    .for(mode);
  if (!season) throw new Error("Fantasy season was not found.");
  return season;
}

export async function lockSeasonForManagerChange(
  tx: FantasyTransaction,
  seasonId: string,
) {
  await lockFantasySeason(tx, seasonId, "share");
  const gameweeks = await tx
    .select({ status: fantasyGameweeks.status })
    .from(fantasyGameweeks)
    .where(eq(fantasyGameweeks.fantasySeasonId, seasonId));
  return canManageSeason(gameweeks);
}
