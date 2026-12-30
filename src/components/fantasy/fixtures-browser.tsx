"use client";
import type { LiveProvider } from "@/lib/live-scores/sources";
import {
  liveTeamSides,
  type LiveTeamAliasIndex,
} from "@/lib/live-scores/team-identity";

import { CalendarDays } from "lucide-react";
import { useMemo, useState } from "react";
import { ClubColor } from "@/components/fantasy/club-colors";
import {
  FixtureMatchDialog,
  isFixtureDetailAvailable,
} from "@/components/fantasy/fixture-match-dialog";
import { GameweekSelector } from "@/components/fantasy/gameweek-selector";
import { useLanguage } from "@/components/fantasy/i18n";
import { LiveMatchDialog } from "@/components/fantasy/live-match-dialog";
import {
  InPlayFallbackDisplay,
  LiveScoreDisplay,
  LiveScoreSource,
} from "@/components/fantasy/live-score-display";
import type { FixturesDataset } from "@/data/fixtures";
import {
  fixtureScheduleNotice,
  localize,
  type CompetitionFixtureView,
} from "@/lib/competition-types";
import { useLiveScores } from "@/lib/live-scores/use-live-scores";
import { useMatchesInPlay } from "@/lib/live-scores/use-matches-in-play";

export type FixturesPageData = FixturesDataset;

function formatMatchDate(kickoffAt: string | null, language: "th" | "en") {
  if (!kickoffAt) return language === "th" ? "วันแข่งขันรอยืนยัน" : "Date TBC";
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Bangkok",
  }).format(new Date(kickoffAt));
}

function getFixtureState(
  fixture: CompetitionFixtureView,
  language: "th" | "en",
) {
  const notice = fixtureScheduleNotice(fixture.status, language);
  if (notice) return notice;
  if (fixture.status === "postponed") {
    const label = language === "th" ? "เลื่อนการแข่งขัน" : "Postponed";
    return { label, accessibleLabel: label };
  }
  const hasScore = fixture.homeScore !== null && fixture.awayScore !== null;
  if (hasScore) {
    const score = `${fixture.homeScore}–${fixture.awayScore}`;
    return {
      label: score,
      accessibleLabel:
        language === "th" ? `ผลการแข่งขัน ${score}` : `Result ${score}`,
    };
  }

  const timeLabel = localize(fixture.timeLabel, language);
  return {
    label: timeLabel,
    accessibleLabel:
      language === "th" ? `เวลาแข่งขัน ${timeLabel}` : `Kickoff ${timeLabel}`,
  };
}

export function FixturesBrowser({
  data,
  enabled,
  aliases,
}: {
  data: FixturesPageData;
  enabled: LiveProvider[];
  aliases: LiveTeamAliasIndex;
}) {
  const { language } = useLanguage();
  const [selectedId, setSelectedId] = useState(
    data.rounds[data.currentRoundIndex]?.id,
  );
  const selectedIndex = data.rounds.findIndex(
    (round) => round.id === selectedId,
  );
  const index = selectedIndex >= 0 ? selectedIndex : data.currentRoundIndex;
  const round = data.rounds[index];
  const text = (th: string, en: string) => (language === "th" ? th : en);
  const weekFixtures = useMemo(() => round?.fixtures ?? [], [round]);
  const scoreFixtures = useMemo(
    () =>
      weekFixtures.map((fixture) => ({
        id: fixture.id,
        kickoffAt: fixture.kickoffAt,
        status: fixture.status,
        homeThai: fixture.home.name.th,
        awayThai: fixture.away.name.th,
        homeName: fixture.home.name.en,
        awayName: fixture.away.name.en,
        competition: "Thai League 1",
        organizerMatchId: fixture.organizerMatchId,
        organizerTournamentId: data.organizerTournamentId,
        teamAliases: liveTeamSides(aliases, fixture.home.id, fixture.away.id),
      })),
    [weekFixtures, data.organizerTournamentId, aliases],
  );
  const scores = useLiveScores(scoreFixtures, "/fixtures", enabled);
  const inPlay = useMatchesInPlay(scoreFixtures);
  const fixturesByDate = weekFixtures.reduce<Map<string, typeof weekFixtures>>(
    (groups, fixture) => {
      const label = formatMatchDate(fixture.kickoffAt, language);
      groups.set(label, [...(groups.get(label) ?? []), fixture]);
      return groups;
    },
    new Map(),
  );

  return (
    <>
      <h1 className="sr-only">
        {text(
          "โปรแกรมและผลไทยลีก 2026/27",
          "Thai League fixtures and results 2026/27",
        )}
      </h1>
      <GameweekSelector
        week={round?.gameweek ?? 1}
        index={index}
        count={data.rounds.length}
        onChange={(next) => setSelectedId(data.rounds[next].id)}
      />
      <div className="fixtures-layout">
        <section className="product-card fixture-list-card" aria-live="polite">
          {[...fixturesByDate.entries()].map(([date, fixtures]) => (
            <div className="fixture-day-group" key={date}>
              <div className="match-day">
                <span>{date}</span>
              </div>
              {fixtures.map((fixture) => {
                const fixtureState = getFixtureState(fixture, language);
                const score =
                  scores.get(fixture.id) ??
                  (fixture.status === "live" &&
                  fixture.homeScore !== null &&
                  fixture.awayScore !== null
                    ? {
                        phase: "live" as const,
                        home: fixture.homeScore,
                        away: fixture.awayScore,
                      }
                    : undefined);
                const inPlayFallback = !score && inPlay.has(fixture.id);
                const stateLabel =
                  score || inPlayFallback
                    ? undefined
                    : fixtureState.accessibleLabel;
                const stateContent = score ? (
                  <LiveScoreDisplay score={score} language={language} />
                ) : inPlayFallback ? (
                  <InPlayFallbackDisplay
                    kickoffLabel={localize(fixture.timeLabel, language)}
                    language={language}
                  />
                ) : (
                  fixtureState.label
                );
                const rowContent = (
                  <>
                    <span
                      className="fixture-row-mobile-state"
                      aria-label={stateLabel}
                    >
                      {stateContent}
                    </span>
                    <span className="fixture-club home">
                      <strong>{localize(fixture.home.name, language)}</strong>
                    </span>
                    <ClubColor
                      color={fixture.home.colors[0]}
                      secondaryColor={fixture.home.colors[1]}
                      className="fixture-club-color fixture-club-color--home"
                      label={text(
                        `สีประจำทีม ${localize(fixture.home.name, language)}`,
                        `${localize(fixture.home.name, language)} team colours`,
                      )}
                    />
                    <b className="fixture-match-state" aria-label={stateLabel}>
                      {stateContent}
                    </b>
                    <ClubColor
                      color={fixture.away.colors[0]}
                      secondaryColor={fixture.away.colors[1]}
                      className="fixture-club-color fixture-club-color--away"
                      label={text(
                        `สีประจำทีม ${localize(fixture.away.name, language)}`,
                        `${localize(fixture.away.name, language)} team colours`,
                      )}
                    />
                    <span className="fixture-club">
                      <strong>{localize(fixture.away.name, language)}</strong>
                    </span>
                  </>
                );
                if (isFixtureDetailAvailable(fixture)) {
                  return (
                    <FixtureMatchDialog
                      key={fixture.id}
                      fixture={fixture}
                      triggerClassName="fixture-row fixture-row--interactive"
                    >
                      {rowContent}
                    </FixtureMatchDialog>
                  );
                }
                if (score && score.phase !== "finished") {
                  const providerFixture = scoreFixtures.find(
                    ({ id }) => id === fixture.id,
                  );
                  return (
                    <LiveMatchDialog
                      key={fixture.id}
                      className="fixture-row"
                      language={language}
                      home={localize(fixture.home.name, language)}
                      away={localize(fixture.away.name, language)}
                      score={score}
                      fixture={providerFixture}
                      enabled={enabled}
                    >
                      {rowContent}
                    </LiveMatchDialog>
                  );
                }
                return (
                  <article className="fixture-row" key={fixture.id}>
                    {rowContent}
                  </article>
                );
              })}
            </div>
          ))}
          {fixturesByDate.size === 0 && (
            <div className="inline-empty-state large" role="status">
              <CalendarDays aria-hidden="true" />
              <strong>
                {text(
                  "ยังไม่มีโปรแกรมใน Gameweek นี้",
                  "No fixtures in this Gameweek",
                )}
              </strong>
              <span>
                {text(
                  "ลองเลือก Gameweek อื่นเพื่อตรวจสอบโปรแกรม",
                  "Choose another Gameweek to check the schedule",
                )}
              </span>
            </div>
          )}
        </section>
      </div>
      <LiveScoreSource language={language} scores={scores} />
    </>
  );
}
