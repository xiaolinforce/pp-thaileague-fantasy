"use client";

import { AppShell } from "@/components/fantasy/app-shell";
import type { LiveProvider } from "@/lib/live-scores/sources";
import type { LiveTeamAliasIndex } from "@/lib/live-scores/team-identity";
import {
  FixturesBrowser,
  type FixturesPageData,
} from "@/components/fantasy/fixtures-browser";

export default function FixturesClient({
  data,
  enabled,
  aliases,
}: {
  data: FixturesPageData;
  enabled: LiveProvider[];
  aliases: LiveTeamAliasIndex;
}) {
  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content fixtures-page">
        <FixturesBrowser data={data} enabled={enabled} aliases={aliases} />
      </main>
    </AppShell>
  );
}
