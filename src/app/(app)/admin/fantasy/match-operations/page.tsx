import {
  getMatchOperation,
  type MatchOperationParams,
} from "@/data/match-operations";
import {
  AdminHeading,
  AdminFilters,
  AdminName,
  AdminNotice,
  GuardedLink,
  NameOption,
  Status,
} from "../components";
import { AdminDate } from "../server-components";
import styles from "../admin.module.css";
import { MatchImportEditor } from "./editor";
import { FixtureScoreEditor } from "./fixture-score-editor";
import { MatchLifecycle } from "./lifecycle";

const statusGuide: Record<string, { th: string; en: string }> = {
  planned: {
    th: "Gameweek นี้ยังไม่เปิด จะเปิดเองเมื่อ Gameweek ก่อนหน้าถูกล็อก",
    en: "This Gameweek opens automatically when the previous one is locked.",
  },
  open: {
    th: "เปิดรับจัดทีมอยู่ เมื่อแมตช์แรกเริ่มแข่งแล้ว ให้ล็อกทีมและเปิด Gameweek ถัดไป",
    en: "Open for team selection. Once the first match kicks off, lock squads and open the next Gameweek.",
  },
  locked: {
    th: "ล็อกทีมแล้ว นำเข้าสถิติทุกแมตช์ก่อนยืนยันคะแนน Final",
    en: "Squads are locked. Import every match before finalizing scores.",
  },
  provisional: {
    th: "ล็อกทีมแล้ว นำเข้าสถิติทุกแมตช์ก่อนยืนยันคะแนน Final",
    en: "Squads are locked. Import every match before finalizing scores.",
  },
  final: {
    th: "ยืนยันคะแนน Final แล้ว ไม่มีงานที่ต้องทำ",
    en: "Scores are final. Nothing else is required.",
  },
};

export default async function MatchOperations({
  searchParams,
}: {
  searchParams: Promise<MatchOperationParams>;
}) {
  const {
    week,
    weeks,
    fixture,
    fixtures,
    canPublishScore,
    editor,
    editorError,
  } = await getMatchOperation(await searchParams);
  const lastWeek = week.number === weeks.at(-1)?.number;
  const guide =
    lastWeek && week.status === "open"
      ? {
          th: "เปิดรับจัดทีมอยู่ เมื่อแมตช์แรกเริ่มแข่งแล้ว ให้ล็อกทีมและปิดฤดูกาล",
          en: "Open for team selection. Once the first match kicks off, lock squads and close the season.",
        }
      : statusGuide[week.status];
  return (
    <>
      <AdminHeading
        title="นำเข้าผลและคะแนน"
        description="บันทึกผลการแข่งขัน เหตุการณ์ และคะแนนทั้งแมตช์"
      >
        <GuardedLink
          className={styles.link}
          href={`/admin/fantasy/match-operations/report?gw=${week.number}`}
        >
          <AdminName th="รายงานประจำ Gameweek" en="Gameweek report" />
        </GuardedLink>
      </AdminHeading>
      <section className={styles.panel}>
        <AdminFilters
          key={`${week.id}:${fixture?.id}`}
          dependencies={{ gw: ["fixture"] }}
        >
          <label>
            <span>Gameweek</span>
            <select name="gw" defaultValue={week.number}>
              {weeks.map((w) => (
                <option key={w.id} value={w.number}>
                  GW {w.number}
                </option>
              ))}
            </select>
          </label>
          {fixture && (
            <label className={styles.searchField}>
              <AdminName th="การแข่งขัน" en="Fixture" />
              <select name="fixture" defaultValue={fixture.id}>
                {fixtures.map((f) => (
                  <NameOption key={f.id} value={f.id} th={f.th} en={f.en} />
                ))}
              </select>
            </label>
          )}
        </AdminFilters>
        {fixture ? (
          <div className={`${styles.matchMeta} ${styles.fixtureMeta}`}>
            <Status value={fixture.status} />
            <AdminDate value={fixture.kickoff} />
            {fixture.home !== null && fixture.away !== null && (
              <strong>
                {fixture.home} – {fixture.away}
              </strong>
            )}
            {fixture.awaitingMatchImport && (
              <AdminName
                th="เผยแพร่ผลแล้ว · รอสถิติ"
                en="Score published · Awaiting statistics"
              />
            )}
          </div>
        ) : (
          <p className={styles.hint}>
            <AdminName
              th="ยังไม่มีการแข่งขันใน Gameweek นี้"
              en="No fixtures in this Gameweek."
            />
          </p>
        )}
      </section>
      {fixture && canPublishScore && (
        <FixtureScoreEditor
          key={`score-${fixture.id}`}
          fixtureId={fixture.id}
          revision={fixture.revision}
          fixtureName={{ th: fixture.th, en: fixture.en }}
          homeScore={fixture.home}
          awayScore={fixture.away}
          awaitingMatchImport={fixture.awaitingMatchImport}
        />
      )}
      <section className={styles.panel} aria-labelledby="gameweek-status">
        <div className={styles.panelHeader}>
          <div>
            <div className={styles.titleRow}>
              <h2 id="gameweek-status">
                <AdminName
                  th={`สถานะ GW ${week.number}`}
                  en={`GW ${week.number} status`}
                />
              </h2>
              <Status value={week.status} />
            </div>
            {guide ? (
              <p className={styles.hint}>
                <AdminName {...guide} />
              </p>
            ) : null}
          </div>
        </div>
        {fixture && week.status !== "provisional" && week.status !== "final" ? (
          <AdminNotice
            title={
              <AdminName
                th="นำเข้าคะแนนได้เมื่อ Gameweek อยู่ในสถานะ Provisional"
                en="Match imports open when this Gameweek is provisional"
              />
            }
          />
        ) : null}
        <MatchLifecycle
          key={week.id}
          gameweekId={week.id}
          number={week.number}
          lastWeek={lastWeek}
          status={week.status}
        />
      </section>
      {editorError && (
        <AdminNotice tone="warning">
          <AdminName {...editorError} />
        </AdminNotice>
      )}
      {editor && fixture ? (
        <MatchImportEditor
          key={`import-${fixture.id}`}
          fixtureId={fixture.id}
          roster={editor.roster}
          latest={editor.latest}
          homeScore={fixture.home}
          awayScore={fixture.away}
        />
      ) : null}
    </>
  );
}
