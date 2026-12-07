import {
  ArrowRight,
  CalendarDays,
  Clock3,
  ListOrdered,
  Newspaper,
  Play,
  Shirt,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell } from "@/components/fantasy/app-shell";
import { FootballTeamMarker } from "@/components/fantasy/football-team-marker";
import { NewsDate } from "@/components/news/news-article-content";
import { NewsImage } from "@/components/news/news-image";
import { newsHref } from "@/components/news/news-urls";
import { buttonVariants } from "@/components/ui/button";
import {
  getHomeOverview,
  type HomeFantasyGameweek,
  type HomeFixtures,
  type HomeStandings,
} from "@/data/home";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { getCurrentFantasyIdentity } from "@/lib/auth/context";
import { localize, type CompetitionClubView } from "@/lib/competition-types";
import { getRequestLanguage } from "@/lib/i18n/server";
import type { NewsFeedCard } from "@/lib/news";
import { pageMetadata } from "@/lib/seo-server";
import { cn } from "@/lib/utils";
import styles from "./home.module.css";

export const generateMetadata = () => pageMetadata("/home");

type Language = InterfaceLanguage;
type Fixture = HomeFixtures["fixtures"][number];

const pick = (language: Language, th: string, en: string) =>
  language === "th" ? th : en;

// Thumbnail on Mobile, then one third of the content column.
const newsImageSizes =
  "(width < 48rem) 128px, (width < 80rem) calc(33vw - 30px), 440px";

function formatDay(kickoffAt: string | null, language: Language) {
  if (!kickoffAt) return pick(language, "วันแข่งขันรอยืนยัน", "Date TBC");
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Bangkok",
  }).format(new Date(kickoffAt));
}

function formatShortDay(kickoffAt: string | null, language: Language) {
  if (!kickoffAt) return pick(language, "รอยืนยันวัน", "Date TBC");
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(kickoffAt));
}

function signed(value: number) {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
}

export default async function HomePage() {
  const language = await getRequestLanguage();
  const [identity, overview] = await Promise.all([
    getCurrentFantasyIdentity(),
    getHomeOverview(language),
  ]);
  const hasTeam = Boolean(identity?.manager && identity.team);
  const fixtures =
    overview.fixtures.status === "fulfilled" ? overview.fixtures.value : null;

  return (
    <AppShell localizeContent={false}>
      <main
        id="main-content"
        className={`content product-content ${styles.page}`}
      >
        <h1 className="sr-only">{pick(language, "หน้าแรก", "Home")}</h1>
        <HomeHero
          language={language}
          hasTeam={hasTeam}
          gameweek={
            overview.fantasy.status === "fulfilled"
              ? overview.fantasy.value
              : null
          }
          nextFixture={fixtures?.next ?? null}
        />
        <div className={styles.columns}>
          <FixturesPreview language={language} data={fixtures} />
          <StandingsPreview
            language={language}
            data={
              overview.standings.status === "fulfilled"
                ? overview.standings.value
                : null
            }
          />
        </div>
        <NewsPreview
          language={language}
          articles={
            overview.news.status === "fulfilled" ? overview.news.value : null
          }
        />
      </main>
    </AppShell>
  );
}

function HomeHero({
  language,
  hasTeam,
  gameweek,
  nextFixture,
}: {
  language: Language;
  hasTeam: boolean;
  gameweek: HomeFantasyGameweek | null;
  nextFixture: Fixture | null;
}) {
  const title = gameweek
    ? pick(
        language,
        `Gameweek ${gameweek.number} เปิดให้จัดทีมแล้ว`,
        `Gameweek ${gameweek.number} is open`,
      )
    : pick(
        language,
        "ติดตามไทยลีกครบในที่เดียว",
        "Your Thai League matchday hub",
      );
  const CtaIcon = hasTeam ? Shirt : Play;

  return (
    <section className={styles.hero} aria-labelledby="home-hero-title">
      <div className={styles.heroMain}>
        <p className={styles.heroEyebrow}>
          {pick(
            language,
            "แฟนตาซีไทยลีก 2026/27",
            "Thai League Fantasy 2026/27",
          )}
        </p>
        <h2 id="home-hero-title" className={styles.heroTitle}>
          {title}
        </h2>
        {gameweek ? (
          <p className={styles.heroDeadline}>
            <Clock3 size={18} aria-hidden="true" />
            <span>
              {pick(language, "ปิดรับจัดทีม", "Deadline")}{" "}
              <strong>{gameweek.deadline[language]}</strong>
            </span>
          </p>
        ) : null}
        <p className={styles.heroDescription}>
          {hasTeam
            ? pick(
                language,
                "เช็กโปรแกรม ตารางคะแนน และข่าวล่าสุด ก่อนปรับทีมให้พร้อมสำหรับสัปดาห์นี้",
                "Check fixtures, the table and the latest news before you set your squad for this week.",
              )
            : pick(
                language,
                "เลือกนักเตะไทยลีก 15 คน จัดตัวจริงและกัปตัน แล้วลุ้นคะแนนจากผลงานจริงทุกสัปดาห์",
                "Pick 15 Thai League players, set your lineup and captain, and score points from real matches every week.",
              )}
        </p>
        <div className={styles.heroActions}>
          <Link
            href="/team"
            prefetch={false}
            className={cn(buttonVariants({ size: "lg" }), styles.heroCta)}
          >
            <CtaIcon data-icon="inline-start" aria-hidden="true" />
            {hasTeam
              ? pick(language, "จัดทีมของฉัน", "Manage my team")
              : pick(language, "เริ่มเล่นแฟนตาซี", "Start playing Fantasy")}
          </Link>
          {!hasTeam && (
            <Link href="/rules" prefetch={false} className={styles.heroLink}>
              {pick(language, "อ่านกติกาเกม", "Read the game rules")}
            </Link>
          )}
        </div>
      </div>
      {nextFixture && (
        <NextFixtureSpotlight language={language} fixture={nextFixture} />
      )}
    </section>
  );
}

function SpotlightClub({
  club,
  language,
}: {
  club: CompetitionClubView;
  language: Language;
}) {
  const name = localize(club.name, language);
  return (
    <div className={styles.spotlightClub}>
      <FootballTeamMarker
        color={club.colors[0]}
        secondaryColor={club.colors[1]}
        size="large"
        label={pick(language, `สีประจำทีม ${name}`, `${name} team colours`)}
      />
      <span className={styles.clubName}>{name}</span>
      <span className={styles.clubShortName} aria-hidden="true">
        {localize(club.shortName, language)}
      </span>
    </div>
  );
}

function NextFixtureSpotlight({
  language,
  fixture,
}: {
  language: Language;
  fixture: Fixture;
}) {
  return (
    <aside
      className={styles.spotlight}
      aria-label={pick(language, "นัดถัดไป", "Next match")}
    >
      <p className={styles.spotlightLabel}>
        <span>{pick(language, "นัดถัดไป", "Next match")}</span>
        <span>Gameweek {fixture.matchweek}</span>
      </p>
      <div className={styles.spotlightMatch}>
        <SpotlightClub club={fixture.home} language={language} />
        <div className={styles.spotlightKickoff}>
          <strong>{localize(fixture.timeLabel, language)}</strong>
          <span>{formatShortDay(fixture.kickoffAt, language)}</span>
        </div>
        <SpotlightClub club={fixture.away} language={language} />
      </div>
    </aside>
  );
}

function SectionHeader({
  id,
  icon: Icon,
  title,
  meta,
  href,
  linkLabel,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  meta?: string | null;
  href: string;
  linkLabel: string;
}) {
  return (
    <header className={styles.sectionHead}>
      <span className={styles.sectionIcon} aria-hidden="true">
        <Icon size={19} strokeWidth={1.9} />
      </span>
      <div className={styles.sectionHeading}>
        <h2 id={id}>{title}</h2>
        {meta ? <p>{meta}</p> : null}
      </div>
      <Link href={href} prefetch={false} className={styles.sectionLink}>
        <span>{linkLabel}</span>
        <span className="sr-only"> {title}</span>
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </header>
  );
}

function SectionState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="inline-empty-state large" role="status">
      <Icon aria-hidden="true" />
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
  );
}

function SectionError({ language }: { language: Language }) {
  return (
    <SectionState
      icon={CalendarDays}
      title={pick(
        language,
        "โหลดข้อมูลส่วนนี้ไม่สำเร็จ",
        "This section could not load",
      )}
      description={pick(
        language,
        "กรุณารีเฟรชหน้าอีกครั้ง หรือเปิดหน้าเต็มจากลิงก์ด้านบน",
        "Refresh the page, or open the full page from the link above.",
      )}
    />
  );
}

function FixtureState({
  fixture,
  language,
}: {
  fixture: Fixture;
  language: Language;
}) {
  if (fixture.status === "postponed") {
    return (
      <b className={cn(styles.fixtureState, styles.fixtureStateMuted)}>
        {pick(language, "เลื่อน", "PP")}
        <span className="sr-only">
          {pick(language, " เลื่อนการแข่งขัน", " Postponed")}
        </span>
      </b>
    );
  }
  if (fixture.homeScore !== null && fixture.awayScore !== null) {
    const score = `${fixture.homeScore}–${fixture.awayScore}`;
    return (
      <b
        className={cn(styles.fixtureState, styles.fixtureStateScore)}
        aria-label={pick(language, `ผลการแข่งขัน ${score}`, `Result ${score}`)}
      >
        {score}
      </b>
    );
  }
  const time = localize(fixture.timeLabel, language);
  return (
    <b
      className={styles.fixtureState}
      aria-label={pick(language, `เวลาแข่งขัน ${time}`, `Kickoff ${time}`)}
    >
      {time}
    </b>
  );
}

function FixtureClub({
  club,
  language,
  side,
}: {
  club: CompetitionClubView;
  language: Language;
  side: "home" | "away";
}) {
  const name = localize(club.name, language);
  const shortName = localize(club.shortName, language);
  return (
    <span
      className={cn(
        styles.fixtureClub,
        side === "home" && styles.fixtureClubHome,
      )}
      title={name}
    >
      <FootballTeamMarker
        color={club.colors[0]}
        secondaryColor={club.colors[1]}
        size="small"
        label={pick(language, `สีประจำทีม ${name}`, `${name} team colours`)}
      />
      <span className={styles.clubName}>{name}</span>
      <span className={styles.clubShortName} aria-hidden="true">
        {shortName}
      </span>
    </span>
  );
}

function FixturesPreview({
  language,
  data,
}: {
  language: Language;
  data: HomeFixtures | null;
}) {
  const groups = new Map<string, Fixture[]>();
  for (const fixture of data?.fixtures ?? []) {
    const day = formatDay(fixture.kickoffAt, language);
    groups.set(day, [...(groups.get(day) ?? []), fixture]);
  }
  const remaining = data ? data.total - data.fixtures.length : 0;

  return (
    <section
      className={`product-card ${styles.section}`}
      aria-labelledby="home-fixtures-title"
    >
      <SectionHeader
        id="home-fixtures-title"
        icon={CalendarDays}
        title={pick(language, "โปรแกรมไทยลีก", "Thai League fixtures")}
        meta={data?.gameweek ? `Gameweek ${data.gameweek}` : null}
        href="/fixtures"
        linkLabel={pick(language, "ดูทั้งหมด", "View all")}
      />
      {!data ? (
        <SectionError language={language} />
      ) : groups.size === 0 ? (
        <SectionState
          icon={CalendarDays}
          title={pick(language, "ยังไม่มีโปรแกรมการแข่งขัน", "No fixtures yet")}
          description={pick(
            language,
            "โปรแกรมไทยลีกจะแสดงที่นี่เมื่อมีการประกาศตารางแข่งขัน",
            "Thai League fixtures appear here once the schedule is published.",
          )}
        />
      ) : (
        <div className={styles.fixtureBody}>
          {[...groups.entries()].map(([day, fixtures]) => (
            <div key={day} className={styles.fixtureDay}>
              <h3 className={styles.fixtureDate}>{day}</h3>
              <ul className={styles.fixtureList}>
                {fixtures.map((fixture) => (
                  <li key={fixture.id} className={styles.fixtureRow}>
                    <FixtureClub
                      club={fixture.home}
                      language={language}
                      side="home"
                    />
                    <FixtureState fixture={fixture} language={language} />
                    <FixtureClub
                      club={fixture.away}
                      language={language}
                      side="away"
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {remaining > 0 && (
            <p className={styles.sectionFootnote}>
              {pick(
                language,
                `และอีก ${remaining} นัดใน Gameweek นี้`,
                `${remaining} more ${remaining === 1 ? "match" : "matches"} this Gameweek`,
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function StandingsPreview({
  language,
  data,
}: {
  language: Language;
  data: HomeStandings | null;
}) {
  const competition = data?.competition
    ? localize(data.competition, language)
    : null;
  const meta = competition
    ? data?.season
      ? `${competition} · ${pick(language, `ฤดูกาล ${data.season}`, data.season)}`
      : competition
    : null;
  const zoneByPosition = new Map(
    (data?.table?.zones ?? []).flatMap((zone) =>
      zone.positions.map((position) => [position, zone] as const),
    ),
  );

  return (
    <section
      className={`product-card ${styles.section}`}
      aria-labelledby="home-standings-title"
    >
      <SectionHeader
        id="home-standings-title"
        icon={ListOrdered}
        title={pick(language, "ตารางคะแนน", "League table")}
        meta={meta}
        href="/standings"
        linkLabel={pick(language, "ดูทั้งหมด", "View all")}
      />
      {!data ? (
        <SectionError language={language} />
      ) : data.rows.length === 0 ? (
        <SectionState
          icon={ListOrdered}
          title={pick(language, "ยังไม่มีตารางคะแนน", "No table yet")}
          description={pick(
            language,
            "ตารางคะแนนจะแสดงที่นี่เมื่อผู้ดูแลระบบอัปเดตข้อมูลหลังจบการแข่งขัน",
            "The table appears here once an administrator updates it after matches are played.",
          )}
        />
      ) : (
        <table className={styles.table}>
          <caption className="sr-only">
            {[pick(language, "5 อันดับแรก", "Top five"), meta]
              .filter(Boolean)
              .join(" · ")}
          </caption>
          <thead>
            <tr>
              <th scope="col" className={styles.positionCell}>
                <abbr title={pick(language, "อันดับ", "Position")}>#</abbr>
              </th>
              <th scope="col" className={styles.tableClubCell}>
                {pick(language, "สโมสร", "Club")}
              </th>
              <th scope="col">
                <abbr title={pick(language, "จำนวนนัดที่แข่ง", "Played")}>
                  {pick(language, "แข่ง", "P")}
                </abbr>
              </th>
              <th scope="col">
                <abbr title={pick(language, "ผลต่างประตู", "Goal difference")}>
                  {pick(language, "+/-", "GD")}
                </abbr>
              </th>
              <th scope="col" className={styles.pointsCell}>
                {pick(language, "คะแนน", "Pts")}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const zone = zoneByPosition.get(row.position);
              const zoneLabel = zone
                ? pick(language, zone.labelTh, zone.labelEn || zone.labelTh)
                : null;
              const name = localize(row.club.name, language);
              return (
                <tr key={row.entryId} data-standings-zone-color={zone?.color}>
                  <td className={styles.positionCell}>
                    <span title={zoneLabel ?? undefined}>{row.position}</span>
                    {zoneLabel && <span className="sr-only"> {zoneLabel}</span>}
                  </td>
                  <th scope="row" className={styles.tableClubCell}>
                    <span className={styles.tableClub} title={name}>
                      <FootballTeamMarker
                        flagCode={row.flagCode}
                        color={row.club.colors[0]}
                        secondaryColor={row.club.colors[1]}
                        size="small"
                        label={pick(
                          language,
                          `สีประจำทีม ${name}`,
                          `${name} team colours`,
                        )}
                      />
                      <span className={styles.clubName}>{name}</span>
                      <span className={styles.clubShortName} aria-hidden="true">
                        {localize(row.club.shortName, language)}
                      </span>
                    </span>
                  </th>
                  <td>{row.played}</td>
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
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function NewsPreview({
  language,
  articles,
}: {
  language: Language;
  articles: NewsFeedCard[] | null;
}) {
  let body: ReactNode;
  if (!articles) {
    body = <SectionError language={language} />;
  } else if (articles.length === 0) {
    body = (
      <SectionState
        icon={Newspaper}
        title={pick(language, "ยังไม่มีข่าวเผยแพร่", "No news published yet")}
        description={pick(
          language,
          "ข่าวไทยลีกและทีมชาติไทยล่าสุดจะแสดงที่นี่",
          "The latest Thai League and Thailand news appears here.",
        )}
      />
    );
  } else {
    body = (
      <ul className={styles.newsList}>
        {articles.map((article) => (
          <li key={article.id}>
            <article className={styles.newsCard}>
              <div className={styles.newsThumb}>
                <NewsImage
                  src={article.imageUrl}
                  alt={
                    language === "th" ? article.imageAltTh : article.imageAltEn
                  }
                  className={styles.newsImage}
                  showLoading
                  sizes={newsImageSizes}
                  fallback={
                    <Image
                      src="/news-card-fallback.webp"
                      alt=""
                      width={960}
                      height={540}
                      className={styles.newsImage}
                      sizes={newsImageSizes}
                    />
                  }
                />
              </div>
              <div className={styles.newsBody}>
                <NewsDate
                  date={new Date(article.publishedAt)}
                  language={language}
                />
                <h3 className={styles.newsTitle}>
                  <Link
                    href={newsHref({}, article.slug)}
                    prefetch={false}
                    className={styles.newsLink}
                  >
                    <span className="line-clamp-2">
                      {language === "th" ? article.titleTh : article.titleEn}
                    </span>
                  </Link>
                </h3>
              </div>
            </article>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className={styles.newsSection} aria-labelledby="home-news-title">
      <SectionHeader
        id="home-news-title"
        icon={Newspaper}
        title={pick(language, "ข่าวล่าสุด", "Latest news")}
        href="/news"
        linkLabel={pick(language, "ดูทั้งหมด", "View all")}
      />
      {articles && articles.length > 0 ? (
        body
      ) : (
        <div className="product-card">{body}</div>
      )}
    </section>
  );
}
