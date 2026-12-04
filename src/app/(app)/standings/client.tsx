"use client";

import { ListOrdered } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { AppShell } from "@/components/fantasy/app-shell";
import { ClubColor } from "@/components/fantasy/club-colors";
import { useLanguage } from "@/components/fantasy/i18n";
import { localize } from "@/lib/competition-types";
import type {
  FormResult,
  StandingZone,
} from "@/lib/fantasy/competition-standings";
import type { LeagueTableData } from "@/data/standings";
import { StandingsSelector } from "./selector";
import styles from "./standings.module.css";

const formCopy: Record<
  FormResult,
  { th: string; en: string; short: { th: string; en: string } }
> = {
  W: { th: "ชนะ", en: "Won", short: { th: "ช", en: "W" } },
  D: { th: "เสมอ", en: "Drawn", short: { th: "ส", en: "D" } },
  L: { th: "แพ้", en: "Lost", short: { th: "พ", en: "L" } },
};

function signed(value: number) {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
}

export default function StandingsClient({ data }: { data: LeagueTableData }) {
  const { language } = useLanguage();
  const text = (th: string, en: string) => (language === "th" ? th : en);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const competition = data.catalog.find(
    (option) => option.slug === data.selection.competition,
  );
  const season = competition?.seasons.find(
    (option) => option.slug === data.selection.season,
  );
  const heading =
    competition && season
      ? text(
          `${competition.name.th} · ฤดูกาล ${season.name.th}`,
          `${competition.name.en} · ${season.name.en}`,
        )
      : text("ตารางคะแนน", "League table");

  function selectTable(selection: LeagueTableData["selection"]) {
    if (
      selection.competition === data.selection.competition &&
      selection.season === data.selection.season
    )
      return;
    const params = new URLSearchParams({
      competition: selection.competition,
      season: selection.season,
    });
    startTransition(() =>
      router.push(`/standings?${params}`, { scroll: false }),
    );
  }

  return (
    <AppShell localizeContent={false}>
      <main
        id="main-content"
        className={`content product-content ${styles.page}`}
      >
        <header className={styles.hero}>
          <div className={styles.heroContent}>
            {data.catalog.length > 0 && (
              <StandingsSelector
                catalog={data.catalog}
                selection={data.selection}
                heading={heading}
                pending={pending}
                onSelect={selectTable}
              />
            )}
            <h1>{text("ตารางคะแนน", "League table")}</h1>
            <span role="status" className={styles.pending}>
              {pending && text("กำลังโหลดตารางคะแนน…", "Loading league table…")}
            </span>
          </div>
        </header>

        <div className={styles.tables} aria-busy={pending}>
          {data.groups?.length ? (
            data.groups.map((group) => (
              <LeagueTableCard
                key={group.id}
                data={group}
                title={localize(group.name, language)}
                showTitle
                showForm={group.rows.some((row) => row.form.length > 0)}
              />
            ))
          ) : (
            <LeagueTableCard
              data={data}
              title={heading}
              showForm={
                !data.sourceUrl || data.rows.some((row) => row.form.length > 0)
              }
            />
          )}
          {data.sourceUrl && (
            <div className={styles.provenance}>
              <a href={data.sourceUrl} target="_blank" rel="noreferrer">
                {text("แหล่งข้อมูลตารางคะแนน", "Standings source")}
              </a>
              {data.updatedAt && (
                <span>
                  {text("อัปเดตบนเว็บไซต์", "Updated on this site")}{" "}
                  <time dateTime={data.updatedAt}>
                    {new Intl.DateTimeFormat(text("th-TH", "en-GB"), {
                      dateStyle: "medium",
                      timeZone: "Asia/Bangkok",
                    }).format(new Date(data.updatedAt))}
                  </time>
                </span>
              )}
            </div>
          )}
        </div>
      </main>
    </AppShell>
  );
}

function LeagueTableCard({
  data,
  title,
  showTitle = false,
  showForm = true,
}: {
  data: Pick<LeagueTableData, "rows" | "zones">;
  title: string;
  showTitle?: boolean;
  showForm?: boolean;
}) {
  const { language } = useLanguage();
  const text = (th: string, en: string) => (language === "th" ? th : en);
  const titleId = useId();
  const zoneByPosition = new Map(
    data.zones.flatMap((zone) =>
      zone.positions.map((position) => [position, zone] as const),
    ),
  );
  const zoneLabel = (zone: StandingZone) =>
    text(zone.labelTh, zone.labelEn || zone.labelTh);

  return (
    <section
      className={`product-card ${styles.card}`}
      aria-labelledby={titleId}
    >
      <h2 id={titleId} className={showTitle ? styles.groupTitle : "sr-only"}>
        {title}
      </h2>
      {data.rows.length === 0 ? (
        <div className="inline-empty-state large" role="status">
          <ListOrdered aria-hidden="true" />
          <strong>
            {text(
              "ยังไม่มีตารางคะแนน",
              "The league table is not available yet",
            )}
          </strong>
          <span>
            {text(
              "ตารางคะแนนจะแสดงที่นี่เมื่อผู้ดูแลระบบอัปเดตข้อมูลหลังจบการแข่งขัน",
              "The table appears here once an administrator updates it after matches are played.",
            )}
          </span>
        </div>
      ) : (
        <>
          <div
            className={styles.scroll}
            tabIndex={0}
            role="region"
            aria-labelledby={titleId}
          >
            <table className={styles.table}>
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr>
                  <th scope="col" className={styles.positionCell}>
                    <abbr title={text("อันดับ", "Position")}>#</abbr>
                  </th>
                  <th scope="col" className={styles.clubCell}>
                    {text("สโมสร", "Club")}
                  </th>
                  <th scope="col">
                    <abbr title={text("จำนวนนัดที่แข่ง", "Played")}>
                      {text("แข่ง", "P")}
                    </abbr>
                  </th>
                  <th scope="col" className={styles.wdl}>
                    <abbr title={text("ชนะ", "Won")}>{text("ชนะ", "W")}</abbr>
                  </th>
                  <th scope="col" className={styles.wdl}>
                    <abbr title={text("เสมอ", "Drawn")}>
                      {text("เสมอ", "D")}
                    </abbr>
                  </th>
                  <th scope="col" className={styles.wdl}>
                    <abbr title={text("แพ้", "Lost")}>{text("แพ้", "L")}</abbr>
                  </th>
                  <th scope="col" className={styles.goals}>
                    <abbr title={text("ประตูได้", "Goals for")}>
                      {text("ได้", "GF")}
                    </abbr>
                  </th>
                  <th scope="col" className={styles.goals}>
                    <abbr title={text("ประตูเสีย", "Goals against")}>
                      {text("เสีย", "GA")}
                    </abbr>
                  </th>
                  <th scope="col">
                    <abbr title={text("ผลต่างประตู", "Goal difference")}>
                      {text("+/-", "GD")}
                    </abbr>
                  </th>
                  <th scope="col" className={styles.pointsCell}>
                    {text("คะแนน", "Pts")}
                  </th>
                  {showForm && (
                    <th scope="col" className={styles.formCell}>
                      {text("5 นัดล่าสุด", "Last 5")}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const zone = zoneByPosition.get(row.position);
                  const name = localize(row.club.name, language);
                  const shortName = localize(row.club.shortName, language);
                  return (
                    <tr
                      key={row.entryId}
                      data-standings-zone-color={zone?.color}
                    >
                      <td className={styles.positionCell}>
                        <span
                          className={styles.position}
                          title={zone && zoneLabel(zone)}
                        >
                          {row.position}
                        </span>
                        {zone && (
                          <span className="sr-only"> {zoneLabel(zone)}</span>
                        )}
                      </td>
                      <th scope="row" className={styles.clubCell}>
                        <span className={styles.club} title={name}>
                          <ClubColor
                            color={row.club.colors[0]}
                            secondaryColor={row.club.colors[1]}
                            size="small"
                            className={styles.clubColor}
                            label={text(
                              `สีประจำทีม ${name}`,
                              `${name} team colours`,
                            )}
                          />
                          <span className={styles.clubName}>{name}</span>
                          <span className={styles.clubShortName}>
                            {shortName}
                          </span>
                        </span>
                      </th>
                      <td>{row.played}</td>
                      <td className={styles.wdl}>{row.won}</td>
                      <td className={styles.wdl}>{row.drawn}</td>
                      <td className={styles.wdl}>{row.lost}</td>
                      <td className={styles.goals}>{row.goalsFor}</td>
                      <td className={styles.goals}>{row.goalsAgainst}</td>
                      <td
                        className={
                          row.goalDifference > 0
                            ? styles.positive
                            : row.goalDifference < 0
                              ? styles.negative
                              : undefined
                        }
                      >
                        {signed(row.goalDifference)}
                      </td>
                      <td className={styles.pointsCell}>
                        <strong>{row.points}</strong>
                        {row.pointsAdjustment !== 0 && (
                          <sup
                            className={styles.adjustmentMark}
                            title={text(
                              `ปรับคะแนน ${signed(row.pointsAdjustment)}`,
                              `Points adjusted ${signed(row.pointsAdjustment)}`,
                            )}
                            aria-label={text(
                              `ปรับคะแนน ${signed(row.pointsAdjustment)}`,
                              `Points adjusted ${signed(row.pointsAdjustment)}`,
                            )}
                          >
                            *
                          </sup>
                        )}
                      </td>
                      {showForm && (
                        <td className={styles.formCell}>
                          {row.form.length ? (
                            <ol
                              className={styles.form}
                              aria-label={text(
                                "ผลงานล่าสุด เรียงจากเก่าไปใหม่",
                                "Recent results, oldest to newest",
                              )}
                            >
                              {[...row.form].reverse().map((result, index) => (
                                <li
                                  key={index}
                                  className={styles[`form_${result}`]}
                                  title={formCopy[result][language]}
                                >
                                  <span aria-hidden="true">
                                    {formCopy[result].short[language]}
                                  </span>
                                  <span className="sr-only">
                                    {formCopy[result][language]}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <span className={styles.muted}>—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.zones.length > 0 && (
            <ul
              className={styles.legend}
              aria-label={text("คำอธิบายสัญลักษณ์อันดับ", "Standings legend")}
              role="list"
            >
              {data.zones.map((zone) => (
                <li
                  key={zone.positions[0]}
                  data-standings-zone-color={zone.color}
                >
                  <span className={styles.legendSwatch} aria-hidden="true" />
                  <span className={styles.legendLabel}>{zoneLabel(zone)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
