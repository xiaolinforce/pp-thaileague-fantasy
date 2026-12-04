import StandingsClient from "./client";
import { getLeagueTable } from "@/data/standings";

export default async function StandingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    competition?: string | string[];
    season?: string | string[];
  }>;
}) {
  const { competition, season } = await searchParams;
  const data = await getLeagueTable({
    competition: typeof competition === "string" ? competition : undefined,
    season: typeof season === "string" ? season : undefined,
  });
  return <StandingsClient data={data} />;
}
