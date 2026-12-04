import Link from "next/link";
import { TranslationNamespace } from "@/components/fantasy/i18n";
import { getAdminStandingsWorkspace } from "@/data/standings";
import { getAdminStandingsCatalog } from "@/data/standings-catalog";
import { AdminHeading, AdminName } from "../components";
import styles from "../admin.module.css";
import { CatalogControls } from "./catalog-controls";
import { standingsAdminTranslations, standingsHref } from "./catalog-copy";
import { SeasonStandingsWorkspace } from "./season-workspace";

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
    catalog.find(({ seasons }) =>
      seasons.some(({ isFeatured }) => isFeatured),
    ) ??
    catalog[0];
  const season =
    competition?.seasons.find(({ slug }) => slug === requestedSeason) ??
    competition?.seasons.find(({ isFeatured }) => isFeatured) ??
    competition?.seasons.find(({ isCurrent }) => isCurrent) ??
    competition?.seasons[0];
  const workspace =
    competition && season
      ? await getAdminStandingsWorkspace(competition.slug, season.slug)
      : null;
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
            <AdminName th="ดูหน้าตารางคะแนน" en="View public standings" />
          </Link>
        ) : null}
      </AdminHeading>
      <CatalogControls
        catalog={catalog}
        competition={competition}
        season={season}
      />
      {competition && season && workspace ? (
        <SeasonStandingsWorkspace
          key={`${competition.slug}:${season.slug}`}
          competitionSlug={competition.slug}
          seasonSlug={season.slug}
          data={workspace}
        />
      ) : null}
    </TranslationNamespace>
  );
}
