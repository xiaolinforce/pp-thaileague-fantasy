import FixturesClient from "./client";
import { getLiveScoreSettings } from "@/data/live-score-settings";
import {
  getLiveScoreTeamAliases,
  liveScoreTeamIds,
} from "@/data/live-score-team-aliases";
import { getFixturesDataset } from "@/data/fixtures";
import { pageMetadata } from "@/lib/seo-server";

export const generateMetadata = () => pageMetadata("/fixtures");

export default async function FixturesPage() {
  const [data, settings] = await Promise.all([
    getFixturesDataset(),
    getLiveScoreSettings(),
  ]);
  const aliases = await getLiveScoreTeamAliases(
    liveScoreTeamIds(
      data.rounds.flatMap((round) => round.fixtures),
      ({ home, away }) => [home.id, away.id],
    ),
    settings.enabled,
  );
  return (
    <FixturesClient data={data} enabled={settings.enabled} aliases={aliases} />
  );
}
