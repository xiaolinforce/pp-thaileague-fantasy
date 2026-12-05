import "server-only";

import { and, eq, sql } from "drizzle-orm";
import {
  fantasyAdminAuditLog,
  fantasyGameweeks,
  fantasySeasons,
  fixtures,
} from "@/db/schema";
import { canPublishFixtureScore } from "./fixture-score";
import {
  fixtureScoreFields,
  PUBLISH_FIXTURE_SCORE_ACTION,
} from "./fixture-score-state";
import { FANTASY_SEASON_SLUG } from "./provisioning";
import { lockFantasySeason, type FantasyTransaction } from "./season-lock";

export async function publishFixtureScore(
  tx: FantasyTransaction,
  fixtureId: string,
  score: { homeScore: number; awayScore: number },
  expectedRevision: string,
  actor: string,
) {
  const [target] = await tx
    .select({ seasonId: fantasySeasons.id })
    .from(fixtures)
    .innerJoin(
      fantasySeasons,
      eq(fantasySeasons.competitionSeasonId, fixtures.competitionSeasonId),
    )
    .where(
      and(
        eq(fixtures.id, fixtureId),
        eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
      ),
    );
  if (!target) return "unavailable";

  const season = await lockFantasySeason(tx, target.seasonId);
  const [fixture] = await tx
    .select({
      status: fixtures.status,
      homeScore: fixtures.homeScore,
      awayScore: fixtures.awayScore,
      weekStatus: fantasyGameweeks.status,
      scoreComplete: fantasyGameweeks.scoreComplete,
      ...fixtureScoreFields,
    })
    .from(fixtures)
    .innerJoin(
      fantasyGameweeks,
      and(
        eq(fantasyGameweeks.fantasySeasonId, season.id),
        eq(fantasyGameweeks.number, fixtures.matchweek),
      ),
    )
    .where(
      and(
        eq(fixtures.id, fixtureId),
        eq(fixtures.competitionSeasonId, season.competitionSeasonId),
      ),
    )
    .for("update", { of: fixtures });
  if (!fixture || !canPublishFixtureScore(fixture)) return "unavailable";

  const before = {
    status: fixture.status,
    homeScore: fixture.homeScore,
    awayScore: fixture.awayScore,
  };
  if (
    before.status === "finished" &&
    before.homeScore === score.homeScore &&
    before.awayScore === score.awayScore
  ) {
    return "unchanged";
  }
  if (fixture.revision !== expectedRevision) return "stale";

  const after = { ...score, status: "finished" as const };
  await tx
    .update(fixtures)
    .set({ ...after, updatedAt: sql`clock_timestamp()` })
    .where(eq(fixtures.id, fixtureId));
  await tx.insert(fantasyAdminAuditLog).values({
    action: PUBLISH_FIXTURE_SCORE_ACTION,
    entityType: "fixture",
    entityId: fixtureId,
    changedBy: actor,
    before,
    after,
  });
  return "saved";
}
