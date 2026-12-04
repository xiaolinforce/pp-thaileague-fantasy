import Link from "next/link";
import { TranslationNamespace } from "@/components/fantasy/i18n";
import { getAdminStandingsEditor } from "@/data/standings";
import { getAdminStandingsCatalog } from "@/data/standings-catalog";
import { DEFAULT_STANDINGS_COMPETITION } from "@/lib/standings-snapshot";
import { AdminHeading, AdminName } from "../components";
import styles from "../admin.module.css";
import { CatalogControls } from "./catalog-controls";
import { standingsAdminTranslations, standingsHref } from "./catalog-copy";
import { StandingsEditor } from "./editor";
import { SnapshotEditor } from "./snapshot-editor";

export default async function AdminStandings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [
    { competition: requestedCompetition, season: requestedSeason },
    catalog,
  ] = await Promise.all([searchParams, getAdminStandingsCatalog()]);
  const competition =
    catalog.find(({ slug }) => slug === requestedCompetition) ??
    catalog.find(({ slug }) => slug === DEFAULT_STANDINGS_COMPETITION) ??
    catalog[0];
  const season =
    competition?.seasons.find(({ slug }) => slug === requestedSeason) ??
    competition?.seasons.find(({ isCurrent }) => isCurrent) ??
    competition?.seasons[0];
  const legacy = season?.isLegacy ? await getAdminStandingsEditor() : null;
  const preview =
    competition && season?.isPublished
      ? standingsHref(competition.slug, season.slug)
      : null;

  return (
    <TranslationNamespace dictionary={standingsAdminTranslations}>
      <AdminHeading
        title="จัดการตารางคะแนน"
        description="เลือกรายการและฤดูกาลเพื่อแก้ไขตารางหรือจัดการการเผยแพร่"
      >
        {preview ? (
          <Link
            className={styles.link}
            href={preview}
            prefetch={false}
            target="_blank"
            rel="noreferrer"
          >
            <AdminName th="ดูหน้าตารางคะแนน" en="View public table" />
          </Link>
        ) : null}
      </AdminHeading>
      <CatalogControls
        key={`${competition?.slug ?? ""}:${season?.slug ?? ""}`}
        catalog={catalog}
        competition={competition}
        season={season}
      />
      {legacy ? <StandingsEditor data={legacy} /> : null}
      {competition && season && !season.isLegacy ? (
        <SnapshotEditor
          key={`${competition.slug}:${season.slug}`}
          competition={competition}
          season={season}
        />
      ) : null}
    </TranslationNamespace>
  );
}
