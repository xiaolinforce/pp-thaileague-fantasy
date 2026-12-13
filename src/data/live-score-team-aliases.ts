import "server-only";

import { and, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { liveScoreTeamAliases } from "@/db/schema";
import { orderedProviders, type LiveProvider } from "@/lib/live-scores/sources";
import type {
  LiveTeamAlias,
  LiveTeamAliasIndex,
} from "@/lib/live-scores/team-identity";

export function liveScoreTeamIds<T>(
  matches: readonly T[],
  ids: (match: T) => readonly (string | null)[],
) {
  return matches.flatMap(ids).filter((id): id is string => id !== null);
}

export async function getLiveScoreTeamAliases(
  ids: readonly string[],
  enabled: readonly LiveProvider[],
): Promise<LiveTeamAliasIndex> {
  const teamIds = [...new Set(ids)];
  if (!teamIds.length || !enabled.length) return {};
  const rows = await db
    .select({
      clubId: liveScoreTeamAliases.clubId,
      externalTeamId: liveScoreTeamAliases.externalTeamId,
      provider: liveScoreTeamAliases.provider,
      name: liveScoreTeamAliases.name,
      providerTeamId: liveScoreTeamAliases.providerTeamId,
      lookupSlug: liveScoreTeamAliases.lookupSlug,
    })
    .from(liveScoreTeamAliases)
    .where(
      and(
        inArray(liveScoreTeamAliases.provider, [...enabled]),
        or(
          inArray(liveScoreTeamAliases.clubId, teamIds),
          inArray(liveScoreTeamAliases.externalTeamId, teamIds),
        ),
      ),
    )
    .orderBy(liveScoreTeamAliases.normalizedName);
  const index: Record<string, LiveTeamAlias[]> = {};
  for (const { clubId, externalTeamId, provider, ...fields } of rows) {
    const teamId = clubId ?? externalTeamId;
    const [source] = orderedProviders([provider]);
    if (teamId && source)
      (index[teamId] ??= []).push({ provider: source, ...fields });
  }
  return index;
}
