import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { thaiFootballMatches } from "@/db/schema";
import {
  getThaiFootballMatches,
  getThaiLeagueClubOptions,
} from "@/data/thai-football";
import { requireAdmin } from "@/lib/auth/context";
import { validMatchUuid } from "@/lib/thai-football-form";
import {
  currentBangkokMonth,
  isThaiFootballMonth,
} from "@/lib/thai-football-month";
import styles from "../admin.module.css";
import { AdminHeading, AdminName, AdminNotice } from "../components";
import { MatchEditor } from "./editor";
import calendarStyles from "./editor.module.css";

const path = "/admin/fantasy/thai-football";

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
  const [matches, teams, match] = await Promise.all([
    getThaiFootballMatches(month),
    getThaiLeagueClubOptions(),
    matchId
      ? db.query.thaiFootballMatches.findFirst({
          where: eq(thaiFootballMatches.id, matchId),
          columns: { sourceKey: false, createdAt: false, updatedAt: false },
        })
      : null,
  ]);
  const results = matches.filter((item) =>
    [
      item.home.name,
      item.home.nameEn,
      item.away.name,
      item.away.nameEn,
      item.competition,
      item.competitionEn,
    ].some((value) => value?.toLowerCase().includes(search.toLowerCase())),
  );
  const listUrl = `${path}?${new URLSearchParams({ month, ...(search && { q: search }) })}`;

  return (
    <>
      <AdminHeading
        title="จัดการโปรแกรมบอลไทย"
        description="เพิ่มแมตช์ แก้ไขกำหนดการ และบันทึกผลการแข่งขัน"
      >
        <Link className={styles.link} href={`/thai-football?month=${month}`}>
          ดูหน้าโปรแกรมบอลไทย
        </Link>
      </AdminHeading>
      <section className={calendarStyles.layout}>
        <div className={calendarStyles.panel}>
          <h2>ค้นหาแมตช์</h2>
          <form className={calendarStyles.filters} action={path} method="get">
            <label>
              เดือน
              <input name="month" type="month" defaultValue={month} required />
            </label>
            <label>
              ชื่อทีม หรือชื่อรายการ
              <input
                name="q"
                type="search"
                defaultValue={search}
                maxLength={100}
              />
            </label>
            <button type="submit" className="primary-button">
              ค้นหา
            </button>
          </form>
          <Link className={styles.link} href={`${listUrl}#match-editor`}>
            เพิ่มแมตช์
          </Link>
          {results.length ? (
            <ul className={calendarStyles.results}>
              {results.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`${listUrl}&match=${item.id}#match-editor`}
                    aria-current={matchId === item.id ? "true" : undefined}
                    prefetch={false}
                  >
                    <span data-localize="off">{item.matchDate}</span>
                    <strong>
                      <AdminName
                        th={item.home.name || item.home.nameEn || ""}
                        en={item.home.nameEn || item.home.name || ""}
                      />
                      {" · "}
                      <AdminName
                        th={item.away.name || item.away.nameEn || ""}
                        en={item.away.nameEn || item.away.name || ""}
                      />
                    </strong>
                    <AdminName
                      th={item.competition}
                      en={item.competitionEn || item.competition}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>ไม่พบแมตช์ที่ตรงกับการค้นหา</p>
          )}
        </div>
        <div id="match-editor" className={calendarStyles.panel}>
          <h2>{match ? "แก้ไขแมตช์" : "เพิ่มแมตช์"}</h2>
          {params.saved === "1" && match ? (
            <AdminNotice title="บันทึกแมตช์แล้ว" tone="success" />
          ) : null}
          {matchId && !match ? (
            <p role="alert">ไม่พบแมตช์ที่ต้องการแก้ไข</p>
          ) : null}
          <MatchEditor
            key={match ? `${match.id}:${match.revision}` : month}
            id={match?.id ?? randomUUID()}
            match={match ?? null}
            teams={teams}
            month={month}
          />
        </div>
      </section>
    </>
  );
}
