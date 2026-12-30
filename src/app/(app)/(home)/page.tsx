import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  ListOrdered,
  Newspaper,
  Play,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell } from "@/components/fantasy/app-shell";
import { FootballTeamMarker } from "@/components/fantasy/football-team-marker";
import { NewsDate } from "@/components/news/news-article-content";
import {
  NewsMotionGroup,
  NewsMotionGroupButton,
} from "@/components/news/news-motion-group";
import { NewsMotionImage } from "@/components/news/news-motion-image";
import { newsHref } from "@/components/news/news-urls";
import { buttonVariants } from "@/components/ui/button";
import {
  getHomeOverview,
  type HomeFixtures,
  type HomeStandings,
} from "@/data/home";
import type {
  ThaiFootballMatch,
  ThaiFootballMatchDay,
} from "@/data/thai-football";
import { LiveScoreDisplay } from "@/components/fantasy/live-score-display";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { START_FANTASY_PATH } from "@/lib/auth/return-to";
import {
  fixtureScheduleNotice,
  localize,
  type CompetitionClubView,
} from "@/lib/competition-types";
import { getRequestLanguage } from "@/lib/i18n/server";
import type { ProviderFixture } from "@/lib/live-scores/providers";
import {
  getLiveScoreTeamAliases,
  liveScoreTeamIds,
} from "@/data/live-score-team-aliases";
import {
  liveTeamSides,
  type LiveTeamAliasIndex,
} from "@/lib/live-scores/team-identity";
import type { LiveProvider } from "@/lib/live-scores/sources";
import type { NewsFeedCard } from "@/lib/news";
import { websiteSchema } from "@/lib/seo";
import { pageMetadata } from "@/lib/seo-server";
import {
  BANGKOK_TIME_ZONE,
  currentBangkokMonth,
} from "@/lib/thai-football-month";
import { cn } from "@/lib/utils";
import styles from "./home.module.css";
import {
  HomeLiveFirstMatches,
  HomeLiveMatchRow,
  HomeLiveScores,
  LiveMatchState,
} from "./live-scores";
import { PlayerGallery } from "./player-gallery";
import { getShuffledPlayerPortraits } from "./player-portraits";

export const generateMetadata = () => pageMetadata("/");

type Language = InterfaceLanguage;
type Fixture = HomeFixtures["fixtures"][number];

const pick = (language: Language, th: string, en: string) =>
  language === "th" ? th : en;

const HOME_THAI_FOOTBALL_LIMIT = 5;

// Thumbnail on Mobile, then one third of the content column.
const newsImageSizes =
  "(width < 48rem) 128px, (width < 80rem) calc(33vw - 30px), 440px";

function formatDay(kickoffAt: string | null, language: Language) {
  if (!kickoffAt) return pick(language, "วันแข่งขันรอยืนยัน", "Date TBC");
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: BANGKOK_TIME_ZONE,
  }).format(new Date(kickoffAt));
}

function formatMatchDate(date: string, language: Language) {
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: BANGKOK_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00+07:00`));
}

function signed(value: number) {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
}

export default async function HomePage() {
  const language = await getRequestLanguage();
  const overview = await getHomeOverview(language);
  const fixtures =
    overview.fixtures.status === "fulfilled" ? overview.fixtures.value : null;
  const liveProviders =
    overview.liveProviders.status === "fulfilled"
      ? overview.liveProviders.value
      : [];
  const thaiFootball =
    overview.thaiFootball.status === "fulfilled"
      ? overview.thaiFootball.value
      : undefined;
  const aliases = await getLiveScoreTeamAliases(
    [
      ...liveScoreTeamIds(fixtures?.fixtures ?? [], ({ home, away }) => [
        home.id,
        away.id,
      ]),
      ...liveScoreTeamIds(thaiFootball?.matches ?? [], ({ home, away }) => [
        home.liveScoreTeamId,
        away.liveScoreTeamId,
      ]),
    ],
    liveProviders,
  );

  return (
    <AppShell localizeContent={false}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteSchema).replace(/</g, "\\u003c"),
        }}
      />
      <main
        id="main-content"
        className={`content product-content ${styles.page}`}
      >
        <h1 className="sr-only">
          {pick(language, "แฟนตาซีไทยลีก", "Thai League Fantasy")}
        </h1>
        <HomeHero language={language} />
        <div className={styles.columns}>
          <FixturesPreview
            language={language}
            data={fixtures}
            liveProviders={liveProviders}
            aliases={aliases}
          />
          <div className={styles.standingsColumn}>
            <StandingsPreview
              language={language}
              data={
                overview.standings.status === "fulfilled"
                  ? overview.standings.value
                  : null
              }
            />
            <PlayerGallery
              key={language}
              initialPortraits={getShuffledPlayerPortraits(language)}
            />
          </div>
          <ThaiFootballPreview
            language={language}
            liveProviders={liveProviders}
            aliases={aliases}
            data={thaiFootball}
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

/** The same invitation for every visitor; Start playing routes managers who
 * already have a team straight to it. */
function HomeHero({ language }: { language: Language }) {
  return (
    <section className={styles.hero} aria-labelledby="home-hero-title">
      <div className={styles.heroMain}>
        <h2 id="home-hero-title" className={styles.heroTitle}>
          {pick(
            language,
            "มาจัดทีมแฟนตาซีของคุณกัน",
            "Build your Fantasy team",
          )}
        </h2>
        <p className={styles.heroDescription}>
          {pick(
            language,
            "เลือกนักเตะไทยลีก 15 คน จัดตัวจริงและกัปตัน แล้วลุ้นคะแนนจากผลงานจริงทุกสัปดาห์",
            "Pick 15 Thai League players, set your lineup and captain, and score points from real matches every week.",
          )}
        </p>
        <div className={styles.heroActions}>
          <Link
            href={START_FANTASY_PATH}
            prefetch={false}
            className={cn(buttonVariants({ size: "lg" }), styles.heroCta)}
          >
            <Play data-icon="inline-start" aria-hidden="true" />
            {pick(language, "เริ่มเล่นแฟนตาซี", "Start playing Fantasy")}
          </Link>
        </div>
      </div>
    </section>
  );
}

function SectionHeader({
  id,
  icon: Icon,
  title,
  meta,
  href,
  linkLabel,
  beforeLink,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  meta?: string | null;
  href: string;
  linkLabel: string;
  beforeLink?: ReactNode;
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
      {beforeLink}
      <Link href={href} prefetch={false} className={styles.sectionLink}>
        <span className={styles.sectionLinkLabel}>{linkLabel}</span>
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

type MatchStateView = {
  /** Visible state; `content` replaces it with a rendered live score. */
  label: string;
  content?: ReactNode;
  liveScore?: { phase: "live"; home: number; away: number };
  /** Omitted when `content` carries its own written phase and score. */
  accessibleLabel?: string;
  tone?: "score" | "muted";
  /** A finished shootout, hung under the score like the calendar. */
  penaltyLabel?: string;
};

function stateContent(state: MatchStateView) {
  return (
    state.content ?? (
      <>
        {state.label}
        {state.penaltyLabel && (
          <span
            className="fixture-score-penalties fixture-score-shootout"
            aria-hidden="true"
          >
            {state.penaltyLabel}
          </span>
        )}
      </>
    )
  );
}

type MatchTeamView = {
  name: string;
  color?: string | null;
  secondaryColor?: string | null;
  flagCode?: string | null;
};

function MatchMarker({
  team,
  language,
  side,
}: {
  team: MatchTeamView;
  language: Language;
  side: "home" | "away";
}) {
  return (
    <FootballTeamMarker
      flagCode={team.flagCode}
      color={team.color}
      secondaryColor={team.secondaryColor}
      label={pick(
        language,
        `สีประจำทีม ${team.name}`,
        `${team.name} team colours`,
      )}
      className={`fixture-club-color fixture-club-color--${side}`}
    />
  );
}

/**
 * Uses the calendars' shared `fixture-row` markup: time or score between the
 * teams on wider screens, and beside two stacked team rows on Mobile.
 */
function MatchRow({
  id,
  home,
  away,
  state,
  language,
}: {
  /** The fixture id the card's live-score poll reports under. */
  id: string;
  home: MatchTeamView;
  away: MatchTeamView;
  state: MatchStateView;
  language: Language;
}) {
  const stateTone = cn(
    state.tone === "score" && styles.stateScore,
    state.tone === "muted" && styles.stateMuted,
  );
  return (
    <li>
      <HomeLiveMatchRow
        fixtureId={id}
        className={cn("fixture-row", styles.matchRow)}
        home={home.name}
        away={away.name}
        storedScore={state.liveScore}
      >
        <LiveMatchState
          fixtureId={id}
          as="span"
          className="fixture-row-mobile-state"
          toneClassName={stateTone}
          accessibleLabel={state.accessibleLabel}
          hasStoredLiveScore={!!state.liveScore}
        >
          {stateContent(state)}
        </LiveMatchState>
        <span className="fixture-club home">
          <strong>{home.name}</strong>
        </span>
        <MatchMarker team={home} language={language} side="home" />
        <LiveMatchState
          fixtureId={id}
          as="b"
          className="fixture-match-state"
          toneClassName={stateTone}
          accessibleLabel={state.accessibleLabel}
          hasStoredLiveScore={!!state.liveScore}
        >
          {stateContent(state)}
        </LiveMatchState>
        <MatchMarker team={away} language={language} side="away" />
        <span className="fixture-club">
          <strong>{away.name}</strong>
        </span>
      </HomeLiveMatchRow>
    </li>
  );
}

function fixtureState(fixture: Fixture, language: Language): MatchStateView {
  const notice = fixtureScheduleNotice(fixture.status, language);
  if (notice) return { ...notice, tone: "muted" };
  if (fixture.status === "postponed") {
    return {
      label: pick(language, "เลื่อน", "PP"),
      accessibleLabel: pick(language, "เลื่อนการแข่งขัน", "Postponed"),
      tone: "muted",
    };
  }
  if (fixture.homeScore !== null && fixture.awayScore !== null) {
    const score = `${fixture.homeScore}–${fixture.awayScore}`;
    if (fixture.status === "live")
      return storedLiveMatchState(
        fixture.homeScore,
        fixture.awayScore,
        language,
      );
    return {
      label: score,
      accessibleLabel: pick(
        language,
        `ผลการแข่งขัน ${score}`,
        `Result ${score}`,
      ),
      tone: "score",
    };
  }
  const time = localize(fixture.timeLabel, language);
  return {
    label: time,
    accessibleLabel: pick(language, `เวลาแข่งขัน ${time}`, `Kickoff ${time}`),
  };
}

function clubTeam(
  club: CompetitionClubView,
  language: Language,
): MatchTeamView {
  return {
    name: localize(club.name, language),
    color: club.colors[0],
    secondaryColor: club.colors[1],
  };
}

function FixturesPreview({
  language,
  data,
  liveProviders,
  aliases,
}: {
  language: Language;
  data: HomeFixtures | null;
  liveProviders: LiveProvider[];
  aliases: LiveTeamAliasIndex;
}) {
  const groups = new Map<string, Fixture[]>();
  for (const fixture of data?.fixtures ?? []) {
    const day = formatDay(fixture.kickoffAt, language);
    groups.set(day, [...(groups.get(day) ?? []), fixture]);
  }

  return (
    <section
      className={`product-card ${styles.section}`}
      aria-labelledby="home-fixtures-title"
    >
      <SectionHeader
        id="home-fixtures-title"
        icon={CalendarDays}
        title={pick(language, "โปรแกรมไทยลีก", "Thai League fixtures")}
        meta={
          data?.gameweek === "makeup"
            ? pick(language, "เกมตกค้าง", "Make-up matches")
            : data?.gameweek
              ? pick(
                  language,
                  `เกมวีค ${data.gameweek}`,
                  `Gameweek ${data.gameweek}`,
                )
              : null
        }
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
        <HomeLiveScores
          language={language}
          enabled={liveProviders}
          fixtures={data.fixtures.map((fixture): ProviderFixture => ({
            id: fixture.id,
            kickoffAt: fixture.kickoffAt,
            status: fixture.status,
            homeThai: fixture.home.name.th,
            awayThai: fixture.away.name.th,
            homeName: fixture.home.name.en,
            awayName: fixture.away.name.en,
            teamAliases: liveTeamSides(
              aliases,
              fixture.home.id,
              fixture.away.id,
            ),
            competition: "Thai League 1",
            organizerMatchId: fixture.organizerMatchId,
            organizerTournamentId: data.organizerTournamentId,
          }))}
        >
          <div className={styles.fixtureBody} aria-live="polite">
            {[...groups.entries()].map(([day, fixtures]) => (
              <div key={day} className={styles.fixtureDay}>
                <h3 className={styles.fixtureDate}>{day}</h3>
                <ul className={styles.fixtureList}>
                  {fixtures.map((fixture) => (
                    <MatchRow
                      key={fixture.id}
                      id={fixture.id}
                      home={clubTeam(fixture.home, language)}
                      away={clubTeam(fixture.away, language)}
                      state={fixtureState(fixture, language)}
                      language={language}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </HomeLiveScores>
      )}
    </section>
  );
}

const thaiKickoff = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: BANGKOK_TIME_ZONE,
});

function thaiText(th: string | null, en: string | null, language: Language) {
  return (language === "th" ? th || en : en || th) ?? "";
}

function thaiFootballTeam(
  team: ThaiFootballMatch["home"],
  language: Language,
): MatchTeamView {
  const name =
    thaiText(team.name, team.nameEn, language) ||
    pick(language, "รอยืนยันทีม", "Team TBC");
  return {
    name,
    color: team.color,
    secondaryColor: team.secondaryColor,
    flagCode: team.flagCode,
  };
}

function thaiFootballState(
  match: ThaiFootballMatch,
  language: Language,
): MatchStateView {
  const notice = fixtureScheduleNotice(match.status, language);
  if (notice) return { ...notice, tone: "muted" };
  if (match.status === "live") {
    const live = pick(language, "กำลังแข่ง", "Live");
    if (match.homeScore !== null && match.awayScore !== null)
      return storedLiveMatchState(match.homeScore, match.awayScore, language);
    return {
      label: pick(language, "สด", "Live"),
      accessibleLabel: live,
      tone: "score",
    };
  }
  if (match.status === "postponed") {
    return {
      label: pick(language, "เลื่อน", "PP"),
      accessibleLabel: pick(language, "เลื่อนการแข่งขัน", "Postponed"),
      tone: "muted",
    };
  }
  if (
    match.status === "finished" &&
    match.homeScore !== null &&
    match.awayScore !== null
  ) {
    const score = `${match.homeScore}–${match.awayScore}`;
    const { homePenalties, awayPenalties } = match;
    const hasPenalties = homePenalties !== null && awayPenalties !== null;
    return {
      label: score,
      accessibleLabel: pick(
        language,
        `ผลการแข่งขัน ${score}${hasPenalties ? ` จุดโทษ ${homePenalties}–${awayPenalties}` : ""}`,
        `Result ${score}${hasPenalties ? `, penalties ${homePenalties}–${awayPenalties}` : ""}`,
      ),
      tone: "score",
      penaltyLabel: hasPenalties
        ? pick(
            language,
            `จุดโทษ ${homePenalties}-${awayPenalties}`,
            `PEN ${homePenalties}-${awayPenalties}`,
          )
        : undefined,
    };
  }
  if (match.status === "finished") {
    return {
      label: pick(language, "จบ", "FT"),
      accessibleLabel: pick(language, "จบการแข่งขัน", "Full time"),
      tone: "muted",
    };
  }
  if (match.kickoffAt) {
    const time = thaiKickoff.format(new Date(match.kickoffAt));
    return {
      label: time,
      accessibleLabel: pick(language, `เวลาแข่งขัน ${time}`, `Kickoff ${time}`),
    };
  }
  return {
    label: pick(language, "รอเวลา", "TBC"),
    accessibleLabel: pick(language, "รอเวลาแข่ง", "Time TBC"),
    tone: "muted",
  };
}

function storedLiveMatchState(
  home: number,
  away: number,
  language: Language,
): MatchStateView {
  const liveScore = { phase: "live", home, away } as const;
  return {
    label: `${home}–${away}`,
    liveScore,
    content: <LiveScoreDisplay score={liveScore} language={language} />,
  };
}

function ThaiFootballPreview({
  language,
  data,
  liveProviders,
  aliases,
}: {
  language: Language;
  liveProviders: LiveProvider[];
  aliases: LiveTeamAliasIndex;
  /** `undefined` when the read failed; `null` when no match day is today or ahead. */
  data: ThaiFootballMatchDay | null | undefined;
}) {
  const meta = data ? formatMatchDate(data.date, language) : null;
  const month = data?.date.slice(0, 7);
  const href =
    month && month !== currentBangkokMonth()
      ? `/thai-football?month=${month}`
      : "/thai-football";

  return (
    <section
      className={`product-card ${styles.section} ${styles.wide}`}
      aria-labelledby="home-thai-football-title"
    >
      <SectionHeader
        id="home-thai-football-title"
        icon={CalendarRange}
        title={pick(language, "โปรแกรมบอลไทย", "Thai football fixtures")}
        meta={meta}
        href={href}
        linkLabel={pick(language, "ดูทั้งหมด", "View all")}
      />
      {data === undefined ? (
        <SectionError language={language} />
      ) : !data?.matches.length ? (
        <SectionState
          icon={CalendarRange}
          title={pick(
            language,
            "ยังไม่มีโปรแกรมบอลไทยเร็วๆ นี้",
            "No upcoming Thai football matches",
          )}
          description={pick(
            language,
            "นัดถัดไปของทีมชาติไทย ฟุตบอลถ้วย และไทยลีก 2 จะแสดงที่นี่เมื่อมีโปรแกรม",
            "The next Thailand, cup and Thai League 2 matches appear here once they are scheduled.",
          )}
        />
      ) : (
        <HomeLiveScores
          language={language}
          enabled={liveProviders}
          fixtures={data.matches.map((match): ProviderFixture => ({
            id: match.id,
            kickoffAt: match.kickoffAt,
            status: match.status,
            homeThai: match.home.name,
            awayThai: match.away.name,
            homeName: match.home.nameEn || match.home.name || "",
            awayName: match.away.nameEn || match.away.name || "",
            teamAliases: liveTeamSides(
              aliases,
              match.home.liveScoreTeamId,
              match.away.liveScoreTeamId,
            ),
            competition: match.competitionEn || match.competition,
            organizerMatchId: match.organizerMatchId,
            organizerTournamentId: match.organizerTournamentId,
          }))}
        >
          <HomeLiveFirstMatches
            limit={HOME_THAI_FOOTBALL_LIMIT}
            matches={data.matches.map((match) => ({
              id: match.id,
              group: thaiText(match.competition, match.competitionEn, language),
              live: match.status === "live",
              settled:
                match.status === "finished" || match.status === "postponed",
              row: (
                <MatchRow
                  id={match.id}
                  home={thaiFootballTeam(match.home, language)}
                  away={thaiFootballTeam(match.away, language)}
                  state={thaiFootballState(match, language)}
                  language={language}
                />
              ),
            }))}
          />
        </HomeLiveScores>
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
      ? `${competition} · ${data.season}`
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
            {[
              pick(
                language,
                `${data.rows.length} อันดับแรก`,
                `Top ${data.rows.length}`,
              ),
              meta,
            ]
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
                <NewsMotionImage
                  src={article.imageUrl}
                  videoUrl={article.videoUrl}
                  alt={
                    language === "th" ? article.imageAltTh : article.imageAltEn
                  }
                  language={language}
                  className={styles.newsImage}
                  eager={false}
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
      <NewsMotionGroup>
        <SectionHeader
          id="home-news-title"
          icon={Newspaper}
          title={pick(language, "ข่าวล่าสุด", "Latest news")}
          href="/news"
          linkLabel={pick(language, "ดูทั้งหมด", "View all")}
          beforeLink={
            articles?.some(({ imageUrl, videoUrl }) => imageUrl && videoUrl) ? (
              <NewsMotionGroupButton language={language} />
            ) : null
          }
        />
        {articles?.length ? body : <div className="product-card">{body}</div>}
      </NewsMotionGroup>
    </section>
  );
}
