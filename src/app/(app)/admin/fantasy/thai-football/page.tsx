import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { ChevronLeft, ChevronRight, FileUp, Plus } from "lucide-react";
import { db } from "@/db";
import { thaiFootballMatches } from "@/db/schema";
import {
  getThaiFootballExternalTeamOptions,
  getThaiFootballMatches,
  getThaiLeagueClubOptions,
  type ThaiFootballMatch,
} from "@/data/thai-football";
import { requireAdmin } from "@/lib/auth/context";
import { validMatchUuid } from "@/lib/thai-football-form";
import {
  adjacentThaiFootballMonth,
  BANGKOK_TIME_ZONE,
  currentBangkokMonth,
  isThaiFootballMonth,
} from "@/lib/thai-football-month";
import { AdminActionButton } from "../admin-action-button";
import styles from "../admin.module.css";
import {
  AdminFilters,
  AdminHeading,
  AdminLocalized,
  AdminName,
  AdminNotice,
  GuardedLink,
  Status,
} from "../components";
import { MatchEditor } from "./editor";
import local from "./editor.module.css";
import { ScoreCheckDialog } from "./score-check-dialog";

const path = "/admin/fantasy/thai-football";

function formatDate(date: string, locale: string, month = false) {
  return new Intl.DateTimeFormat(
    locale,
    month
      ? { month: "long", year: "numeric", timeZone: "UTC" }
      : {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        },
  ).format(new Date(`${date}${month ? "-01" : ""}T00:00:00Z`));
}

function kickoff(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: BANGKOK_TIME_ZONE,
      }).format(new Date(value))
    : null;
}

function teamName(team: ThaiFootballMatch["home"]) {
  return {
    th: team.name || team.nameEn || "—",
    en: team.nameEn || team.name || "—",
  };
}

export default async function AdminThaiFootball({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const month = isThaiFootballMonth(params.month)
    ? params.month
    : currentBangkokMonth();
  const search =
    typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const matchId =
    typeof params.match === "string" && validMatchUuid(params.match)
      ? params.match
      : null;
  const [matches, teams, externalTeams, match] = await Promise.all([
    getThaiFootballMatches(month),
    getThaiLeagueClubOptions(),
    getThaiFootballExternalTeamOptions(),
    matchId
      ? db.query.thaiFootballMatches.findFirst({
          where: eq(thaiFootballMatches.id, matchId),
          columns: { sourceKey: false, createdAt: false, updatedAt: false },
        })
      : null,
  ]);
  const needle = search.toLowerCase();
  const results = matches.filter((item) =>
    [
      item.home.name,
      item.home.nameEn,
      item.home.shortNameTh,
      item.home.shortNameEn,
      item.away.name,
      item.away.nameEn,
      item.away.shortNameTh,
      item.away.shortNameEn,
      item.competition,
      item.competitionEn,
    ].some((value) => value?.toLowerCase().includes(needle)),
  );
  const groups = Map.groupBy(results, (item) => item.matchDate);
  const finished = matches.filter((item) => item.status === "finished").length;
  const monthUrl = (value: string) =>
    `${path}?${new URLSearchParams({ month: value, ...(search && { q: search }) })}`;
  const listUrl = monthUrl(month);
  const previous = adjacentThaiFootballMonth(month, -1);
  const next = adjacentThaiFootballMonth(month, 1);
  const selected = match
    ? matches.find((item) => item.id === match.id)
    : undefined;
  const monthName = {
    th: formatDate(month, "th-TH", true),
    en: formatDate(month, "en-GB", true),
  };

  return (
    <AdminLocalized>
      <AdminHeading
        title="จัดการโปรแกรมบอลไทย"
        description="เพิ่มแมตช์ แก้ไขกำหนดการ และบันทึกผลการแข่งขัน"
      >
        <a
          className={styles.link}
          href={`/thai-football?month=${month}`}
          target="_blank"
          rel="noreferrer"
        >
          ดูหน้าโปรแกรมบอลไทย
        </a>
        <GuardedLink
          className={`secondary-button ${local.buttonLink}`}
          href={`${path}/import?month=${month}`}
        >
          <FileUp aria-hidden="true" width={16} height={16} />
          นำเข้าแมตช์หลายรายการ
        </GuardedLink>
        <GuardedLink
          className={`primary-button ${local.buttonLink}`}
          href={`${listUrl}#match-editor`}
        >
          <Plus aria-hidden="true" width={16} height={16} />
          เพิ่มแมตช์
        </GuardedLink>
      </AdminHeading>

      <section className={styles.panel} aria-label="ค้นหาแมตช์">
        <AdminFilters key={`${month}:${search}`}>
          <div className={local.monthField}>
            <label>
              <span>เดือน</span>
              <input name="month" type="month" defaultValue={month} required />
            </label>
            <div className={local.monthSteps}>
              {previous ? (
                <GuardedLink
                  className={local.stepLink}
                  href={monthUrl(previous)}
                  aria-label="เดือนก่อนหน้า"
                  title="เดือนก่อนหน้า"
                >
                  <ChevronLeft aria-hidden="true" width={18} height={18} />
                </GuardedLink>
              ) : null}
              {next ? (
                <GuardedLink
                  className={local.stepLink}
                  href={monthUrl(next)}
                  aria-label="เดือนถัดไป"
                  title="เดือนถัดไป"
                >
                  <ChevronRight aria-hidden="true" width={18} height={18} />
                </GuardedLink>
              ) : null}
            </div>
          </div>
          <label className={styles.searchField}>
            <span>ชื่อทีม หรือชื่อรายการ</span>
            <input
              data-localize="off"
              name="q"
              type="search"
              defaultValue={search}
              maxLength={100}
            />
          </label>
          <AdminActionButton
            className="secondary-button"
            pendingLabel="กำลังค้นหา…"
          >
            ค้นหา
          </AdminActionButton>
        </AdminFilters>
      </section>

      <div className={`${styles.workbench} ${local.workbench}`}>
        <section className={styles.panel} aria-labelledby="match-list">
          <div className={styles.panelHeader}>
            <div>
              <h2 id="match-list">
                <AdminName
                  th={`แมตช์เดือน${monthName.th}`}
                  en={`Matches in ${monthName.en}`}
                />
              </h2>
              <p className={styles.hint}>
                <AdminName
                  th={
                    search
                      ? `พบ ${results.length} จาก ${matches.length} แมตช์`
                      : `${matches.length} แมตช์ · จบแล้ว ${finished} แมตช์`
                  }
                  en={
                    search
                      ? `${results.length} of ${matches.length} matches`
                      : `${matches.length} matches · ${finished} finished`
                  }
                />
              </p>
            </div>
            {search ? (
              <GuardedLink
                className={styles.link}
                href={`${path}?month=${month}`}
              >
                ล้างการค้นหา
              </GuardedLink>
            ) : null}
          </div>
          {results.length ? (
            <div
              className={styles.scroll}
              tabIndex={0}
              role="region"
              aria-label="รายการแมตช์"
            >
              <table className={`${styles.table} ${local.table}`}>
                <thead>
                  <tr>
                    <th scope="col">เวลาเริ่ม</th>
                    <th scope="col">คู่แข่งขัน</th>
                    <th scope="col">สถานะ</th>
                  </tr>
                </thead>
                {[...groups].map(([date, items]) => (
                  <tbody key={date}>
                    <tr className={styles.groupRow}>
                      <th colSpan={3} scope="colgroup">
                        <time dateTime={date}>
                          <AdminName
                            th={formatDate(date, "th-TH")}
                            en={formatDate(date, "en-GB")}
                          />
                        </time>
                      </th>
                    </tr>
                    {items.map((item) => {
                      const home = teamName(item.home);
                      const away = teamName(item.away);
                      const time = kickoff(item.kickoffAt);
                      const score =
                        item.status === "finished" &&
                        item.homeScore !== null &&
                        item.awayScore !== null
                          ? `${item.homeScore}–${item.awayScore}`
                          : null;
                      const pens =
                        item.homePenalties !== null &&
                        item.awayPenalties !== null
                          ? `${item.homePenalties}–${item.awayPenalties}`
                          : null;
                      return (
                        <tr
                          key={item.id}
                          aria-current={
                            matchId === item.id ? "true" : undefined
                          }
                        >
                          <td className={local.time}>
                            {time ? (
                              <span data-localize="off">{time}</span>
                            ) : (
                              <span className={local.muted}>
                                ยังไม่ระบุเวลา
                              </span>
                            )}
                          </td>
                          <td>
                            <GuardedLink
                              className={`${styles.link} ${local.matchLink}`}
                              href={`${listUrl}&match=${item.id}#match-editor`}
                              scroll={false}
                            >
                              <AdminName
                                th={`${home.th} ${score ?? "พบ"} ${away.th}`}
                                en={`${home.en} ${score ?? "vs"} ${away.en}`}
                              />
                            </GuardedLink>
                            <span className={styles.cellMeta}>
                              <AdminName
                                th={[
                                  item.competition,
                                  item.round,
                                  pens && `จุดโทษ ${pens}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                                en={[
                                  item.competitionEn || item.competition,
                                  item.roundEn || item.round,
                                  pens && `Pens ${pens}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              />
                            </span>
                            <span className={local.inlineStatus}>
                              <Status value={item.status} />
                            </span>
                          </td>
                          <td>
                            <Status value={item.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          ) : (
            <div className={styles.empty}>
              <p>
                {search
                  ? "ไม่พบแมตช์ที่ตรงกับการค้นหา"
                  : "ยังไม่มีแมตช์ในเดือนนี้"}
              </p>
            </div>
          )}
        </section>

        <section
          id="match-editor"
          className={`${styles.panel} ${styles.stickyPanel} ${local.editorPanel} ${matchId ? styles.editorFirst : ""}`}
          aria-labelledby="match-editor-title"
        >
          <div className={styles.panelHeader}>
            <div>
              <h2 id="match-editor-title">
                {match ? "แก้ไขแมตช์" : "เพิ่มแมตช์ใหม่"}
              </h2>
              <p className={styles.hint}>
                {selected ? (
                  <AdminName
                    th={`${teamName(selected.home).th} พบ ${teamName(selected.away).th} · ${formatDate(selected.matchDate, "th-TH")}`}
                    en={`${teamName(selected.home).en} vs ${teamName(selected.away).en} · ${formatDate(selected.matchDate, "en-GB")}`}
                  />
                ) : match ? (
                  <span data-localize="off">{match.matchDate}</span>
                ) : (
                  "กรอกทีมและวันแข่งขัน แล้วกดบันทึก"
                )}
              </p>
            </div>
            {match ? (
              <GuardedLink
                className={styles.link}
                href={`${listUrl}#match-editor`}
              >
                ยกเลิกการเลือก
              </GuardedLink>
            ) : null}
          </div>
          {match && (
            <div className="mb-4">
              <ScoreCheckDialog
                key={match.id}
                id={match.id}
                matchup={
                  selected && {
                    th: `${teamName(selected.home).th} พบ ${teamName(selected.away).th}`,
                    en: `${teamName(selected.home).en} vs ${teamName(selected.away).en}`,
                  }
                }
              />
            </div>
          )}
          {params.saved === "1" && match ? (
            <AdminNotice title="บันทึกแมตช์แล้ว" tone="success" />
          ) : null}
          {matchId && !match ? (
            <AdminNotice title="ไม่พบแมตช์ที่ต้องการแก้ไข" tone="danger" />
          ) : null}
          <MatchEditor
            key={match ? `${match.id}:${match.revision}` : month}
            id={match?.id ?? randomUUID()}
            match={match ?? null}
            teams={teams}
            externalTeams={externalTeams}
            month={month}
          />
        </section>
      </div>
    </AdminLocalized>
  );
}
