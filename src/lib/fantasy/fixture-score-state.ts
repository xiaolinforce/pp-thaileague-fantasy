import "server-only";

import { sql, type SQLWrapper } from "drizzle-orm";
import {
  fantasyAdminAuditLog,
  fantasyPlayerMatchStats,
  fixtures,
} from "@/db/schema";

export const PUBLISH_FIXTURE_SCORE_ACTION = "publish_fixture_score";
export const IMPORT_MATCH_BATCH_ACTION = "import_match_batch";

export function fixtureAwaitsMatchImport(fixtureId: SQLWrapper) {
  const audit = fantasyAdminAuditLog;
  return sql<boolean>`exists (
    select 1 from ${audit} where ${audit.entityType} = 'fixture'
      and ${audit.entityId} = ${fixtureId} and ${audit.action} = ${PUBLISH_FIXTURE_SCORE_ACTION}
  ) and not exists (
    select 1 from ${audit} where ${audit.entityType} = 'fixture'
      and ${audit.entityId} = ${fixtureId} and ${audit.action} = ${IMPORT_MATCH_BATCH_ACTION}
  )`;
}

export const fixtureScoreFields = {
  kickedOff: sql<boolean>`coalesce(${fixtures.kickoffAt} <= now(), false)`,
  hasPlayerStats: sql<boolean>`exists (
    select 1 from ${fantasyPlayerMatchStats} where ${fantasyPlayerMatchStats.fixtureId} = ${fixtures.id}
  )`,
  hasShootout: sql<boolean>`(${fixtures.homePenaltyScore} is not null or ${fixtures.awayPenaltyScore} is not null)`,
  awaitingMatchImport: fixtureAwaitsMatchImport(fixtures.id),
  revision: sql<string>`extract(epoch from ${fixtures.updatedAt})::text`,
};
