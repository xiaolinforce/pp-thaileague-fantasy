import type { LiveProvider } from "./sources";

export type LiveTeamAlias = {
  provider: LiveProvider;
  name: string;
  providerTeamId: string | null;
  lookupSlug: string | null;
};

export type LiveTeamAliasIndex = Readonly<
  Record<string, readonly LiveTeamAlias[] | undefined>
>;

export type LiveTeamSides = {
  home: readonly LiveTeamAlias[];
  away: readonly LiveTeamAlias[];
};

type TeamNames = {
  homeName: string;
  awayName: string;
  homeThai?: string | null;
  awayThai?: string | null;
  teamAliases?: LiveTeamSides;
};

export function normalizeLiveTeamName(provider: LiveProvider, value: unknown) {
  if (typeof value !== "string") return "";
  const name = value.normalize("NFKD").trim().toLowerCase();
  if (provider === "thscore")
    return name.replace(/\s+/g, "").replace(/เอฟซี$/, "");
  if (/[\u0e00-\u0e7f]/.test(name)) return "";
  return name
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\butd\b/g, "united")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function liveTeamSides(
  index: LiveTeamAliasIndex,
  homeId: string | null,
  awayId: string | null,
): LiveTeamSides {
  return { home: index[homeId ?? ""] ?? [], away: index[awayId ?? ""] ?? [] };
}

type PublishedTeam = { name: unknown; id?: unknown };

function publishedId(value: unknown) {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

export function matchesPublishedTeamSide(
  fixture: TeamNames,
  provider: LiveProvider,
  side: "home" | "away",
  home: PublishedTeam,
  away: PublishedTeam,
) {
  const reported = { home, away };
  const normalize = (name: unknown) => normalizeLiveTeamName(provider, name);
  const names =
    provider === "thscore"
      ? { home: fixture.homeThai, away: fixture.awayThai }
      : { home: fixture.homeName, away: fixture.awayName };
  const aliases = (side: "home" | "away") =>
    fixture.teamAliases?.[side].filter((row) => row.provider === provider) ??
    [];
  const homeId = publishedId(home.id);
  if (homeId && homeId === publishedId(away.id)) return false;
  const other = side === "home" ? "away" : "home";
  const name = normalize(reported[side].name);
  const id = publishedId(reported[side].id);
  const ownAliases = aliases(side);
  const otherAliases = aliases(other);
  const matchesName = (team: typeof side, rows: readonly LiveTeamAlias[]) =>
    Boolean(
      name &&
      (name === normalize(names[team]) ||
        rows.some((row) => name === normalize(row.name))),
    );
  if (matchesName(other, otherAliases)) return false;
  if (id) {
    if (otherAliases.some((row) => row.providerTeamId === id)) return false;
    const knownIds = ownAliases.flatMap((row) => row.providerTeamId ?? []);
    if (knownIds.length) return knownIds.includes(id);
  }
  return matchesName(side, ownAliases);
}

export function matchPublishedTeams(
  fixture: TeamNames,
  provider: LiveProvider,
  home: PublishedTeam,
  away: PublishedTeam,
) {
  return (
    matchesPublishedTeamSide(fixture, provider, "home", home, away) &&
    matchesPublishedTeamSide(fixture, provider, "away", home, away)
  );
}

export function sportScoreLookupSlugs(fixture: TeamNames) {
  return (["home", "away"] as const).flatMap((side) => {
    const aliases = fixture.teamAliases?.[side] ?? [];
    const slugs = aliases
      .filter((entry) => entry.provider === "sportscore")
      .flatMap(({ lookupSlug }) =>
        lookupSlug && /^[a-z0-9-]{1,120}$/.test(lookupSlug) ? [lookupSlug] : [],
      );
    const name = side === "home" ? fixture.homeName : fixture.awayName;
    return slugs.length
      ? slugs
      : [normalizeLiveTeamName("sportscore", name)].filter(Boolean);
  });
}
