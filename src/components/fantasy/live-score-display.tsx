import {
  liveProviders,
  providerNames,
  providerSites,
} from "@/lib/live-scores/sources";
import { Fragment } from "react";
import type { AppLanguage, LocalizedText } from "@/lib/competition-types";
import type { LiveScore } from "@/lib/live-scores/model";

const phaseLabels = {
  live: { th: "สด", en: "Live" },
  "second-half": { th: "ครึ่งหลัง", en: "2nd half" },
  halftime: { th: "พักครึ่ง", en: "Half-time" },
  "extra-time": { th: "ต่อเวลา", en: "Extra time" },
  "extra-halftime": { th: "พักต่อเวลา", en: "ET break" },
  penalties: { th: "ดวลจุดโทษ", en: "Shootout" },
} satisfies Record<Exclude<LiveScore["phase"], "finished">, LocalizedText>;

export function LiveScoreDisplay({
  score,
  language,
}: {
  score: Pick<
    LiveScore,
    | "phase"
    | "home"
    | "away"
    | "minute"
    | "stoppageMinute"
    | "homePens"
    | "awayPens"
  >;
  language: AppLanguage;
}) {
  const { phase } = score;
  const minute = score.stoppageMinute ?? score.minute;
  const isFinal = phase === "finished";
  const clockRunning =
    phase === "live" || phase === "second-half" || phase === "extra-time";
  const showMinute = minute !== undefined && clockRunning;
  return (
    <>
      {isFinal ? (
        <span className="fixture-score-result">
          {score.home}–{score.away}
        </span>
      ) : (
        <>
          <span className="fixture-score-badge">
            {showMinute ? (
              <>
                <span className="sr-only">{phaseLabels[phase][language]} </span>
                {minute}′
              </>
            ) : (
              phaseLabels[phase][language]
            )}
          </span>
          <span>
            {score.home}–{score.away}
          </span>
        </>
      )}
      {score.homePens !== undefined && score.awayPens !== undefined && (
        <small className="fixture-score-penalties">
          {language === "th" ? "จุดโทษ" : "Pens"} {score.homePens}–
          {score.awayPens}
        </small>
      )}
    </>
  );
}

/**
 * Stands in for a live score while a match is being played but no source has
 * reported one: the same blinking pill as a live score, above the kickoff
 * time instead of a scoreline.
 */
export function InPlayFallbackDisplay({
  kickoffLabel,
  language,
}: {
  kickoffLabel: string;
  language: AppLanguage;
}) {
  return (
    <>
      <span className="fixture-score-badge" aria-hidden="true">
        {language === "th" ? "แข่ง" : "Live"}
      </span>
      <span className="sr-only">
        {language === "th"
          ? `กำลังแข่งขัน เริ่ม ${kickoffLabel}`
          : `In play, kicked off ${kickoffLabel}`}
      </span>
      <span aria-hidden="true">{kickoffLabel}</span>
    </>
  );
}

export function LiveScoreSource({
  language,
  scores,
}: {
  language: AppLanguage;
  scores: ReadonlyMap<string, LiveScore>;
}) {
  const sources = new Set(
    Array.from(scores.values())
      .filter((score) => score.phase !== "finished")
      .flatMap((score) => score.sources),
  );
  if (!sources.size) return null;

  return (
    <p className="fixture-score-source">
      {language === "th" ? "ข้อมูลสกอร์สดจาก " : "Live scores from "}
      {liveProviders
        .filter((key) => sources.has(key))
        .map((key, index) => (
          <Fragment key={key}>
            {index > 0 && " · "}
            <a href={providerSites[key]} rel="dofollow">
              {providerNames[key]}
            </a>
          </Fragment>
        ))}
    </p>
  );
}
