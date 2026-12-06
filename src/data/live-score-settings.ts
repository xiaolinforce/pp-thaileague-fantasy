import "server-only";
import { db } from "@/db";
import { liveScoreSettings } from "@/db/schema";
import { defaultProviders, orderedProviders } from "@/lib/live-scores/sources";

export async function getLiveScoreSettings() {
  const [settings] = await db.select().from(liveScoreSettings).limit(1);
  return {
    enabled: settings ? orderedProviders(settings.enabled) : defaultProviders,
    revision: settings?.revision ?? 0,
  };
}
