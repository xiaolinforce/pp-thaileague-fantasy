"use client";

import { BookOpen, Info } from "lucide-react";
import { useMemo } from "react";
import { PublicLinks } from "./public-links";

import { AppShell } from "@/components/fantasy/app-shell";
import { DocumentToc, PageHero } from "@/components/fantasy/document-page";
import { useLanguage } from "@/components/fantasy/i18n";
import { buildFantasyRuleSections } from "@/lib/fantasy/rule-content";
import { THAI_LEAGUE_FANTASY_RULES as rules } from "@/lib/fantasy/rules";
import styles from "./public.module.css";

export default function RulesPage() {
  const { language } = useLanguage();
  const th = language === "th";
  const gettingStarted = th
    ? [
        [
          "เลือก “เริ่มเล่น” ในเมนูแฟนตาซี",
          "เล่นแบบ Guest บนอุปกรณ์นี้ หรือสมัครด้วยอีเมลหรือ Google เพื่อตั้งชื่อทีมและเล่นข้ามอุปกรณ์ หากเข้าสู่ระบบแล้ว ให้เปิด “ทีมของฉัน”",
        ],
        [
          `เลือกนักเตะ ${rules.squadSize} คน`,
          "เลือกเองหรือกด “จัดตัวอัตโนมัติ” จากนั้นจัดตัวจริง 11 คน เลือกกัปตันและรองกัปตัน แล้วเรียงลำดับตัวสำรอง",
        ],
        [
          "กด “บันทึกทีม” ก่อนปิดรับ",
          "เช็กเวลาปิดรับ (Deadline) ที่หน้า “ทีมของฉัน” ระบบใช้ทีมล่าสุดที่บันทึกไว้ ถ้าถึงเวลาปิดรับแล้วยังไม่เคยบันทึกทีมครบ รอบนั้นจะได้ 0 คะแนน",
        ],
      ]
    : [
        [
          "Choose Start playing in the Fantasy menu",
          "Play as a Guest on this device or sign up with email or Google to name your team and play across devices. Already signed in? Open My Team.",
        ],
        [
          `Pick ${rules.squadSize} players`,
          "Choose players yourself or use Auto-fill. Pick 11 starters, name a captain and vice-captain, then put your substitutes in order.",
        ],
        [
          "Select Save Team before the deadline",
          "Check the deadline on My Team. Your last saved squad counts. If you’ve never saved a complete squad by the deadline, you score 0 for that round.",
        ],
      ];
  const sections = useMemo(
    () => buildFantasyRuleSections(language),
    [language],
  );

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content reading-page">
        <PageHero
          icon={<BookOpen />}
          title={th ? "กติกาและวิธีเล่น" : "Rules and how to play"}
          description={
            th
              ? "ทุกอย่างที่ต้องรู้ ตั้งแต่จัดทีม เปลี่ยนตัว ใช้ชิป ไปจนถึงการคิดคะแนน"
              : "Everything you need to know, from picking a squad and making transfers to chips and scoring."
          }
        />

        <div className="rules-page-layout">
          <DocumentToc
            className="rules-toc"
            collapseOnCompact
            label={th ? "ส่วนต่างๆ ของกติกา" : "Rules sections"}
            heading={th ? "ในหน้านี้" : "On this page"}
            items={[
              {
                id: "getting-started",
                label: th ? "เริ่มเล่น" : "Getting started",
              },
              ...sections.map((section) => ({
                id: section.id,
                label: section.tocLabel ?? section.title,
              })),
            ]}
          />

          <article className="product-card rules-document">
            <section
              className="rules-document-section"
              id="getting-started"
              aria-labelledby="getting-started-heading"
            >
              <h2 id="getting-started-heading">
                {th ? "เริ่มเล่นใน 3 ขั้นตอน" : "Get started in 3 steps"}
              </h2>
              <p className={styles.lead}>
                {th
                  ? "เลือกนักเตะไทยลีก 1 มาจัดทีมของคุณ แต่ละรอบแข่งขันเรียกว่า Gameweek (GW) คุณจะได้คะแนนตามผลงานจริงของนักเตะในรอบนั้น"
                  : "Pick Thai League 1 players for your team. Each round is called a Gameweek (GW). You earn points from your players’ real performances in that round."}
              </p>
              <ol className={styles.quickStart}>
                {gettingStarted.map(([title, description], index) => (
                  <li key={title}>
                    <span className={styles.stepNumber} aria-hidden="true">
                      {index + 1}
                    </span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </li>
                ))}
              </ol>
              <p>
                {th
                  ? "หลังแข่ง ดูคะแนนที่ “คะแนนทีมฉัน” และเช็กอันดับที่ “ลีกของฉัน” สมาชิกสร้างลีกส่วนตัวเพื่อแข่งกับเพื่อนได้"
                  : "After matches, check My Team Points for your score and My Leagues for your rank. Members can create private leagues to compete with friends."}
              </p>
              <p className={styles.note}>
                <Info aria-hidden="true" />
                <span>
                  {th
                    ? "PP Football จัดทำเกมนี้อย่างอิสระ เกมนี้ไม่ใช่เกมทางการของไทยลีก เล่นฟรี ไม่มีเงินรางวัลหรือการพนัน"
                    : "PP Football runs this game independently. It is not an official Thai League game. It’s free to play, with no cash prizes or gambling."}
                </span>
              </p>
            </section>
            {sections.map((section) => (
              <section
                className="rules-document-section"
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                key={section.id}
              >
                <h2 id={`${section.id}-heading`}>{section.title}</h2>
                <p>{section.summary}</p>
                {section.table && (
                  <>
                    {section.id === "scoring" && (
                      <p id="scoring-scroll-hint">
                        {th
                          ? "หากเห็นไม่ครบทุกตำแหน่ง เลื่อนตารางซ้าย–ขวาเพื่อดูคะแนน"
                          : "Scroll the table sideways if not all positions are visible."}
                      </p>
                    )}
                    <div
                      className={styles.tableScroll}
                      role={section.id === "scoring" ? "region" : undefined}
                      tabIndex={section.id === "scoring" ? 0 : undefined}
                      aria-labelledby={
                        section.id === "scoring"
                          ? `${section.id}-caption`
                          : undefined
                      }
                      aria-describedby={
                        section.id === "scoring"
                          ? "scoring-scroll-hint"
                          : undefined
                      }
                    >
                      <table
                        className={`${styles.rulesTable} ${section.id === "scoring" ? styles.scoringTable : ""}`}
                      >
                        <caption id={`${section.id}-caption`}>
                          {section.table.caption}
                        </caption>
                        <thead>
                          <tr>
                            {section.table.headings.map((heading) => (
                              <th scope="col" key={heading}>
                                {heading}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {section.table.rows.map((row) => (
                            <tr key={row.id}>
                              <th scope="row">{row.label}</th>
                              {row.values.map((value, index) => (
                                <td key={section.table!.headings[index + 1]}>
                                  {value}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                <ul>
                  {section.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                {section.details && (
                  <details className={styles.ruleDetails}>
                    <summary>{section.details.title}</summary>
                    <ul>
                      {section.details.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            ))}
          </article>
        </div>
        <PublicLinks />
      </main>
    </AppShell>
  );
}
