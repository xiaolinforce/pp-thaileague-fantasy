"use client";

import { AppShell } from "@/components/fantasy/app-shell";
import type { LiveProvider } from "@/lib/live-scores/sources";
import {
  FixturesBrowser,
  type FixturesPageData,
} from "@/components/fantasy/fixtures-browser";

export default function FixturesClient({
  data,
  enabled,
}: {
  data: FixturesPageData;
  enabled: LiveProvider[];
}) {
  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content fixtures-page">
        <FixturesBrowser data={data} enabled={enabled} />
      </main>
    </AppShell>
  );
}
