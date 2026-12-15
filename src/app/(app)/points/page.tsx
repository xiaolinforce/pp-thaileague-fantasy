import { getRequestLanguage } from "@/lib/i18n/server";
import { translateLegacyEnglish } from "@/lib/i18n/legacy";
import { Zap } from "lucide-react";
import { redirect } from "next/navigation";

import { FantasySignIn } from "@/app/fantasy-sign-in";
import { AppShell, PageHeader } from "@/components/fantasy/app-shell";
import { PointsPlayerToken } from "@/components/fantasy/points-player-token";
import { getFantasyPointsState } from "@/data/fantasy";
import { getFantasyNavigationAvailability } from "@/data/navigation";
import { getAuthSession } from "@/lib/auth/context";
import { parsePointsGameweek } from "@/lib/fantasy/points-gameweek";
import {
  getDisplayedPlayerPoints,
  sortBenchMembersForDisplay,
} from "@/lib/fantasy/points-presentation";
import { getScoringCaptainId } from "@/lib/fantasy/captaincy";
import { PointsGameweekSwitcher } from "./gameweek-switcher";
import { HighestScoreDialog } from "./highest-score-dialog";

const positionRows = [
  "goalkeeper",
  "defender",
  "midfielder",
  "forward",
] as const;

export default async function PointsPage({
  searchParams,
}: {
  searchParams: Promise<{ gw?: string | string[] }>;
}) {
  const query = await searchParams;
  const parsedGameweek = parsePointsGameweek(query.gw);
  if (!(await getAuthSession())) {
    const returnTo = parsedGameweek.requested
      ? `/points?gw=${parsedGameweek.requested}`
      : "/points";
    return <FantasySignIn returnTo={returnTo} />;
  }

  const language = await getRequestLanguage();
  const translate =
    language === "en" ? translateLegacyEnglish : (text: string) => text;
  const navigationAvailability = await getFantasyNavigationAvailability();
  if (!navigationAvailability.pointsEnabled) redirect("/team");

  const points = await getFantasyPointsState(parsedGameweek.requested);
  const isCanonicalGameweek =
    parsedGameweek.canonical &&
    (!parsedGameweek.supplied ||
      points.fantasy.gameweek.number === parsedGameweek.requested);
  if (!isCanonicalGameweek) {
    redirect(`/points?gw=${points.fantasy.gameweek.number}`);
  }
  const resultByPlayer = new Map(
    points.players.map((player) => [player.fantasyPlayerId, player]),
  );
  const autoSubstitutions = points.teamScore?.autoSubstitutions ?? [];
  const autoSubIn = new Set(autoSubstitutions.map((item) => item.in));
  const autoSubOut = new Set(autoSubstitutions.map((item) => item.out));
  const fieldMembers = points.squad.filter(
    (member) =>
      (member.lineupRole === "starter" &&
        !autoSubOut.has(member.fantasyPlayerId)) ||
      autoSubIn.has(member.fantasyPlayerId),
  );
  const benchMembers = sortBenchMembersForDisplay(
    points.squad.filter(
      (member) =>
        (member.lineupRole === "bench" &&
          !autoSubIn.has(member.fantasyPlayerId)) ||
        autoSubOut.has(member.fantasyPlayerId),
    ),
    points.squad,
    autoSubstitutions,
  );
  const countedIds = new Set(
    points.fantasy.selection.activeChip === "bench_boost"
      ? points.squad.map((member) => member.fantasyPlayerId)
      : fieldMembers.map((member) => member.fantasyPlayerId),
  );
  const captain = points.squad.find(
    (member) => member.captainRole === "captain",
  );
  const viceCaptain = points.squad.find(
    (member) => member.captainRole === "vice_captain",
  );
  const scoringCaptainId = getScoringCaptainId(
    captain?.fantasyPlayerId ?? null,
    viceCaptain?.fantasyPlayerId ?? null,
    resultByPlayer,
    points.fantasy.gameweek.scoreComplete,
  );
  const captainMultiplier =
    points.fantasy.selection.activeChip === "triple_captain" ? 3 : 2;
  const playerContribution = (fantasyPlayerId: string) => {
    const rawPoints = resultByPlayer.get(fantasyPlayerId)?.totalPoints ?? 0;
    return getDisplayedPlayerPoints({
      rawPoints,
      counted: countedIds.has(fantasyPlayerId),
      isScoringCaptain: scoringCaptainId === fantasyPlayerId,
      captainMultiplier,
    });
  };
  const total = points.teamScore?.totalPoints ?? 0;
  const transferPoints =
    points.teamScore?.transferPoints ?? points.fantasy.selection.transferPoints;
  const activeChipLabel =
    points.fantasy.selection.activeChip === "triple_captain"
      ? translate("กัปตัน ×3")
      : points.fantasy.selection.activeChip === "bench_boost"
        ? translate("นับตัวสำรอง")
        : points.fantasy.selection.activeChip === "wildcard"
          ? translate("ซื้อขายตัวอิสระ")
          : null;

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content">
        <PageHeader
          title={translate("คะแนน")}
          actions={
            <PointsGameweekSwitcher
              gameweeks={points.gameweeks}
              selected={points.fantasy.gameweek.number}
              className="points-week-switcher--header"
            />
          }
        />

        <div className="points-layout points-pitch-layout">
          <PointsGameweekSwitcher
            gameweeks={points.gameweeks}
            selected={points.fantasy.gameweek.number}
            className="points-week-switcher--rail"
          />
          <section
            className="points-score-rail"
            aria-label={translate("สรุปคะแนน Gameweek")}
          >
            <article className="points-score-card points-score-card--supporting">
              <span>{translate("คะแนนเฉลี่ย")}</span>
              <strong>{points.gameweekSummary.averagePoints}</strong>
              <small>{translate("คะแนน")}</small>
            </article>
            <article className="points-score-card points-score-card--primary">
              <strong>{total}</strong>
              <span>
                {translate(
                  points.fantasy.gameweek.scoreComplete
                    ? "คะแนน Final"
                    : "คะแนนชั่วคราว",
                )}
              </span>
            </article>
            <HighestScoreDialog
              team={points.highestScoringTeam}
              players={points.players}
              scoreComplete={points.fantasy.gameweek.scoreComplete}
            />
          </section>

          <div className="points-pitch-stack">
            {transferPoints > 0 ? (
              <div className="points-transfer-deduction">
                <strong className="points-transfer-deduction__label">
                  {translate("หักคะแนน Transfer")}
                </strong>
                <strong className="points-transfer-deduction__amount">
                  −{transferPoints}
                </strong>
              </div>
            ) : null}
            <section className="product-card points-pitch-card">
              {activeChipLabel ? (
                <div className="points-chip-banner">
                  <span className="points-chip-banner__icon" aria-hidden="true">
                    <Zap size={16} fill="currentColor" />
                  </span>
                  <strong className="points-chip-banner__label">
                    {activeChipLabel}
                  </strong>
                </div>
              ) : null}
              <div
                className={`points-pitch${points.squad.length === 0 ? " is-empty" : ""}`}
              >
                <div className="field-lines" aria-hidden="true">
                  <span />
                  <i />
                  <b />
                </div>
                {points.squad.length === 0 ? (
                  <div className="points-empty-squad" role="status">
                    <strong>
                      {translate("ไม่มีทีมที่บันทึกไว้สำหรับ Gameweek นี้")}
                    </strong>
                    <span>
                      {points.fantasy.seasonFinished
                        ? translate(
                            "ฤดูกาลนี้สิ้นสุดแล้ว จึงไม่สามารถจัดทีมย้อนหลังได้",
                          )
                        : language === "th"
                          ? "เลยเดดไลน์ของเกมวีคนี้แล้ว จึงไม่สามารถจัดทีมย้อนหลังได้"
                          : "The deadline has passed. You can’t pick a squad for this Gameweek."}
                    </span>
                  </div>
                ) : (
                  <div className="points-pitch-rows">
                    {positionRows.map((position) => (
                      <div className="points-pitch-row" key={position}>
                        {fieldMembers
                          .filter((member) => member.position === position)
                          .map((member) => (
                            <PointsPlayerToken
                              key={member.fantasyPlayerId}
                              member={member}
                              points={playerContribution(
                                member.fantasyPlayerId,
                              )}
                              counted
                              substitution={
                                autoSubIn.has(member.fantasyPlayerId)
                                  ? "in"
                                  : undefined
                              }
                              result={resultByPlayer.get(
                                member.fantasyPlayerId,
                              )}
                              multiplier={
                                scoringCaptainId === member.fantasyPlayerId
                                  ? captainMultiplier
                                  : 1
                              }
                            />
                          ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {points.squad.length > 0 && (
                <div className="points-bench-panel">
                  <div className="bench-title">
                    <h3>{translate("ม้านั่งสำรอง")}</h3>
                    <small className="text-muted-foreground">
                      {translate(
                        points.fantasy.selection.activeChip === "bench_boost"
                          ? "นับคะแนน"
                          : "ไม่นับคะแนน",
                      )}
                    </small>
                  </div>
                  <div className="points-bench-grid">
                    {benchMembers.map((member, index) => (
                      <div
                        className="points-bench-item"
                        key={member.fantasyPlayerId}
                      >
                        <b>{index === 0 ? "GK" : index}</b>
                        <PointsPlayerToken
                          member={member}
                          points={playerContribution(member.fantasyPlayerId)}
                          counted={countedIds.has(member.fantasyPlayerId)}
                          substitution={
                            autoSubOut.has(member.fantasyPlayerId)
                              ? "out"
                              : undefined
                          }
                          showPositionBadge
                          result={resultByPlayer.get(member.fantasyPlayerId)}
                          multiplier={
                            scoringCaptainId === member.fantasyPlayerId
                              ? captainMultiplier
                              : 1
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
