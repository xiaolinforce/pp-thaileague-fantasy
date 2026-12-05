import "server-only";
import { sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { transactionDb } from "@/db/transaction";
import { requireAdmin } from "@/lib/auth/context";
import { canPublishFixtureScore } from "@/lib/fantasy/fixture-score";
import { fixtureScoreFields } from "@/lib/fantasy/fixture-score-state";
import { FANTASY_SEASON_SLUG } from "@/lib/fantasy/provisioning";
import {
  getLatestMatchImport,
  getMatchImportRoster,
  MatchImportError,
} from "@/lib/fantasy/match-import-service";

export type MatchOperationParams = { gw?: string; fixture?: string };
export async function getMatchOperation(params: MatchOperationParams) {
  await requireAdmin();
  const weeks = (
    await db.execute<{
      id: string;
      number: number;
      status: string;
      competition: string;
      scoreComplete: boolean;
    }>(sql`
    select g.id, g.number, g.status::text, s.competition_season_id competition,
      g.score_complete "scoreComplete"
    from fantasy_gameweeks g join fantasy_seasons s on s.id=g.fantasy_season_id
    where s.slug=${FANTASY_SEASON_SLUG} order by g.number`)
  ).rows;
  const week = params.gw
    ? weeks.find((w) => String(w.number) === params.gw)
    : (weeks.findLast((w) => w.status === "provisional") ??
      weeks.find((w) => w.status === "open") ??
      weeks.at(-1));
  if (!week) return notFound();
  const fixtures = (
    await db.execute<{
      id: string;
      th: string;
      en: string;
      status: string;
      kickoff: string | null;
      home: number | null;
      away: number | null;
      kickedOff: boolean;
      hasPlayerStats: boolean;
      hasShootout: boolean;
      awaitingMatchImport: boolean;
      revision: string;
    }>(sql`
    select fixtures.id, h.display_name_th || ' พบ ' || a.display_name_th th,
      h.display_name_en || ' vs ' || a.display_name_en en, fixtures.status::text,
      fixtures.kickoff_at::text kickoff, fixtures.home_score home, fixtures.away_score away,
      ${fixtureScoreFields.kickedOff} "kickedOff", ${fixtureScoreFields.hasPlayerStats} "hasPlayerStats",
      ${fixtureScoreFields.hasShootout} "hasShootout", ${fixtureScoreFields.awaitingMatchImport} "awaitingMatchImport",
      ${fixtureScoreFields.revision} revision
    from fixtures join competition_entries h on h.id=fixtures.home_entry_id
    join competition_entries a on a.id=fixtures.away_entry_id
    where fixtures.competition_season_id=${week.competition}::uuid and fixtures.matchweek=${week.number}
    order by fixtures.kickoff_at nulls last, fixtures.id`)
  ).rows;
  const fixture = params.fixture
    ? fixtures.find((f) => f.id === params.fixture)
    : fixtures[0];
  if (params.fixture && !fixture) return notFound();
  const importState =
    fixture && week.status === "provisional"
      ? await transactionDb
          .transaction(async (tx) => ({
            editor: {
              roster: await getMatchImportRoster(tx, fixture.id),
              latest: await getLatestMatchImport(tx, fixture.id),
            },
            editorError: null,
          }))
          .catch((error: unknown) => {
            if (!(error instanceof MatchImportError)) throw error;
            return {
              editor: null,
              editorError: { th: error.messageTh, en: error.message },
            };
          })
      : { editor: null, editorError: null };
  return {
    week,
    weeks,
    fixture,
    fixtures,
    canPublishScore:
      fixture &&
      canPublishFixtureScore({
        ...fixture,
        weekStatus: week.status,
        scoreComplete: week.scoreComplete,
      }),
    ...importState,
  };
}
