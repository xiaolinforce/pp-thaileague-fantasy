import { cache } from "react";
import { getLeagueTable, hasStandingsRows } from "@/data/standings";
import { getRequestLanguage } from "@/lib/i18n/server";
import { publicMetadata } from "@/lib/seo";
import StandingsClient from "./client";

type SearchParams = {
  competition?: string | string[];
  season?: string | string[];
};

type Props = { searchParams: Promise<SearchParams> };

const readStandings = cache((competition?: string, season?: string) =>
  getLeagueTable({ competition, season }),
);

function readSelectedTable({ competition, season }: SearchParams) {
  return readStandings(
    typeof competition === "string" ? competition : undefined,
    typeof season === "string" ? season : undefined,
  );
}

export async function generateMetadata({ searchParams }: Props) {
  const [language, { competition, season }, data] = await Promise.all([
    getRequestLanguage(),
    searchParams,
    searchParams.then(readSelectedTable),
  ]);
  const selectedCompetition = data.catalog.find(
    ({ slug }) => slug === data.selection.competition,
  );
  const selectedSeason = selectedCompetition?.seasons.find(
    ({ slug }) => slug === data.selection.season,
  );
  const name = selectedCompetition?.name[language];
  const label = selectedSeason?.name[language];
  const metadata = publicMetadata(
    "/standings",
    language,
    name && label
      ? language === "th"
        ? [
            `ตารางคะแนน${name} ฤดูกาล ${label}`,
            `ดูอันดับ คะแนน ผลต่างประตู และสถิติชนะ เสมอ แพ้ของแต่ละทีมใน${name} ฤดูกาล ${label}`,
          ]
        : [
            `${name} standings ${label}`,
            `See team rankings, points, goal difference, wins, draws and losses in ${name} for ${label}.`,
          ]
      : undefined,
  );

  if (
    competition !== undefined ||
    season !== undefined ||
    !hasStandingsRows(data)
  ) {
    return { ...metadata, robots: { index: false, follow: true } };
  }
  return metadata;
}

export default async function StandingsPage({ searchParams }: Props) {
  const data = await readSelectedTable(await searchParams);
  return <StandingsClient data={data} />;
}
