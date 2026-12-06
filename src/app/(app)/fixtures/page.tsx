import FixturesClient from "./client";
import { getLiveScoreSettings } from "@/data/live-score-settings";
import { getFixturesDataset } from "@/data/fixtures";
import { pageMetadata } from "@/lib/seo-server";

export const generateMetadata = () => pageMetadata("/fixtures");

export default async function FixturesPage() {
  const [data, settings] = await Promise.all([
    getFixturesDataset(),
    getLiveScoreSettings(),
  ]);
  return <FixturesClient data={data} enabled={settings.enabled} />;
}
