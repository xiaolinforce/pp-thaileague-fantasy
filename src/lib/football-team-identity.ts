import type { LocalizedText } from "./competition-types";
import { footballFlagCodes } from "./football-flags";

function nameKey(name: string) {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
}

function clubNameKey(name: string) {
  return nameKey(
    name
      .replace(/\butd\b/gi, "united")
      .replace(/(?:[\s.-]+(?:f\.?c\.?|football club)|เอฟซี)\s*$/i, ""),
  );
}

type ClubNames = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
  displayNameTh: string | null;
  displayNameEn: string | null;
};

export function indexFootballClubs<Club extends ClubNames>(clubs: Club[]) {
  const byId = new Map<string, Club>();
  const byName = new Map<string, Set<string>>();

  for (const club of clubs) {
    byId.set(club.id, club);
    for (const name of [
      club.slug,
      club.nameTh,
      club.nameEn,
      club.displayNameTh,
      club.displayNameEn,
    ]) {
      if (!name) continue;
      const key = clubNameKey(name);
      const matches = byName.get(key) ?? new Set<string>();
      matches.add(club.id);
      byName.set(key, matches);
    }
  }

  function find(nameTh: string | null, nameEn: string | null) {
    const thai = nameTh ? byName.get(clubNameKey(nameTh)) : undefined;
    const english = nameEn ? byName.get(clubNameKey(nameEn)) : undefined;
    const matches =
      thai && english
        ? [...thai].filter((id) => english.has(id))
        : [...(thai ?? english ?? [])];
    return matches.length === 1 ? byId.get(matches[0]) : undefined;
  }

  return { byId, find };
}

const countryAliases = {
  "China PR": "cn",
  "Korea Republic": "kr",
  "Korea DPR": "kp",
  "Kyrgyz Republic": "kg",
  "IR Iran": "ir",
  "Hong Kong, China": "hk",
  "Chinese Taipei": "tw",
  ไชนีสไทเป: "tw",
  England: "gb-eng",
  อังกฤษ: "gb-eng",
  Scotland: "gb-sct",
  สกอตแลนด์: "gb-sct",
  Wales: "gb-wls",
  เวลส์: "gb-wls",
  "Northern Ireland": "gb-nir",
  ไอร์แลนด์เหนือ: "gb-nir",
} satisfies Record<string, (typeof footballFlagCodes)[number]>;

function countryNameIndex(language: "th" | "en") {
  const names = new Intl.DisplayNames(language, {
    type: "region",
    fallback: "none",
  });
  const countries = new Map<string, string>();
  for (const code of footballFlagCodes) {
    if (code.length !== 2) continue;
    const name = names.of(code.toUpperCase());
    if (name) countries.set(nameKey(name), code);
  }
  for (const [name, code] of Object.entries(countryAliases)) {
    countries.set(nameKey(name), code);
  }
  return countries;
}

const countryByThaiName = countryNameIndex("th");
const countryByEnglishName = countryNameIndex("en");

export function nationalTeamFlagCode(name: LocalizedText) {
  const th = countryByThaiName.get(nameKey(name.th));
  const en = countryByEnglishName.get(nameKey(name.en));
  return th && en && th !== en ? null : (th ?? en ?? null);
}
