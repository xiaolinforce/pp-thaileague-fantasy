import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clubs,
  fantasyAdminAuditLog,
  liveScoreTeamAliases,
  thaiFootballExternalTeams,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/context";
import { liveProviders } from "@/lib/live-scores/sources";
import { teamAliasEntityType } from "./copy";
import { TeamAliasesEditor, type AliasSnapshot } from "./editor";

function snapshot(
  values: Record<string, unknown> | null,
): AliasSnapshot | null {
  if (!values || typeof values.name !== "string") return null;
  const provider = liveProviders.find((source) => source === values.provider);
  if (!provider) return null;
  const team = values.team;
  const teamName =
    team && typeof team === "object"
      ? {
          th: "th" in team && typeof team.th === "string" ? team.th : null,
          en: "en" in team && typeof team.en === "string" ? team.en : null,
        }
      : null;
  return {
    provider,
    name: values.name,
    teamName,
    providerTeamId:
      typeof values.providerTeamId === "string" ? values.providerTeamId : null,
    lookupSlug:
      typeof values.lookupSlug === "string" ? values.lookupSlug : null,
  };
}

export default async function AdminLiveScoreTeams() {
  await requireAdmin();
  const [aliases, siteClubs, externalTeams, history] = await Promise.all([
    db
      .select()
      .from(liveScoreTeamAliases)
      .orderBy(asc(liveScoreTeamAliases.name)),
    db.select({ id: clubs.id, th: clubs.nameTh, en: clubs.nameEn }).from(clubs),
    db
      .select({
        id: thaiFootballExternalTeams.id,
        th: thaiFootballExternalTeams.nameTh,
        en: thaiFootballExternalTeams.nameEn,
        countryCode: thaiFootballExternalTeams.countryCode,
      })
      .from(thaiFootballExternalTeams),
    db
      .select()
      .from(fantasyAdminAuditLog)
      .where(eq(fantasyAdminAuditLog.entityType, teamAliasEntityType))
      .orderBy(desc(fantasyAdminAuditLog.createdAt))
      .limit(30),
  ]);

  return (
    <TeamAliasesEditor
      aliases={aliases.flatMap((alias) => {
        const provider = liveProviders.find(
          (source) => source === alias.provider,
        );
        if (!provider) return [];
        return [
          {
            id: alias.id,
            provider,
            team: alias.clubId
              ? `club:${alias.clubId}`
              : `external:${alias.externalTeamId}`,
            name: alias.name,
            providerTeamId: alias.providerTeamId,
            lookupSlug: alias.lookupSlug,
            revision: alias.revision,
          },
        ];
      })}
      teams={[
        ...siteClubs.map(({ id, ...team }) => ({
          ...team,
          value: `club:${id}`,
        })),
        ...externalTeams.map(({ id, ...team }) => ({
          ...team,
          value: `external:${id}`,
        })),
      ]}
      history={history.flatMap((entry) => {
        const after = snapshot(entry.after);
        return after
          ? [
              {
                id: entry.id,
                at: entry.createdAt.toISOString(),
                actor: entry.changedBy,
                before: snapshot(entry.before),
                after,
              },
            ]
          : [];
      })}
    />
  );
}
