import "server-only";

import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { clubs, clubVisualIdentities, competitionEntries } from "@/db/schema";
import type { ClubColorPalette } from "@/lib/competition-types";
import { indexFootballClubs } from "@/lib/football-team-identity";

const readClubIdentities = unstable_cache(
  () =>
    db
      .select({
        id: clubs.id,
        slug: clubs.slug,
        nameTh: clubs.nameTh,
        nameEn: clubs.nameEn,
        shortNameTh: clubs.shortNameTh,
        shortNameEn: clubs.shortNameEn,
        displayNameTh: competitionEntries.displayNameTh,
        displayNameEn: competitionEntries.displayNameEn,
        identity: {
          topLeftColor: clubVisualIdentities.topLeftColor,
          topRightColor: clubVisualIdentities.topRightColor,
          bottomLeftColor: clubVisualIdentities.bottomLeftColor,
          bottomRightColor: clubVisualIdentities.bottomRightColor,
        },
      })
      .from(clubs)
      .leftJoin(clubVisualIdentities, eq(clubVisualIdentities.clubId, clubs.id))
      .leftJoin(competitionEntries, eq(competitionEntries.clubId, clubs.id)),
  ["public-football-club-identities"],
  { revalidate: 300, tags: ["fixtures-dataset"] },
);

export async function getFootballClubIdentities() {
  const rows = await readClubIdentities();
  return indexFootballClubs(
    rows.map(({ identity, ...club }) => ({
      ...club,
      colors: identity
        ? ([
            identity.topLeftColor,
            identity.topRightColor,
            identity.bottomLeftColor,
            identity.bottomRightColor,
          ] satisfies ClubColorPalette)
        : null,
    })),
  );
}
