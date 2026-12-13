import type { LiveProvider } from "./sources";
import type { LiveTeamAlias, LiveTeamSides } from "./team-identity";

export function teamAlias(
  provider: LiveProvider,
  name: string,
  lookupSlug?: string,
): LiveTeamAlias {
  return {
    provider,
    name,
    providerTeamId: null,
    lookupSlug: lookupSlug ?? null,
  };
}

export function aliasesFor(
  provider: LiveProvider,
  home: string,
  away: string,
): LiveTeamSides {
  return {
    home: [teamAlias(provider, home)],
    away: [teamAlias(provider, away)],
  };
}
