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
    "phase" | "home" | "away" | "minute" | "homePens" | "awayPens"
  >;
  language: AppLanguage;
}) {
  const { phase, minute } = score;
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
        <span className="fixture-score-display">
          <small
            className={
              showMinute
                ? "fixture-score-badge fixture-score-badge--minute"
                : "fixture-score-badge"
            }
          >
            {showMinute ? (
              <>
                <span className="sr-only">{phaseLabels[phase][language]} </span>
                {minute}′
              </>
            ) : (
              phaseLabels[phase][language]
            )}
          </small>
          <span className="fixture-score-value">
            {score.home}–{score.away}
          </span>
        </span>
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

export function LiveScoreSource({
  language,
  scores,
}: {
  language: AppLanguage;
  scores: ReadonlyMap<string, LiveScore>;
}) {
  const hasLiveScore = Array.from(scores.values()).some(
    ({ phase }) => phase !== "finished",
  );
  if (!hasLiveScore) return null;

  return (
    <p className="fixture-score-source">
      {language === "th" ? "ข้อมูลสกอร์สดจาก " : "Live scores from "}
      <a
        href="https://sportscore.com/"
        rel="dofollow"
        title="Sports data by SportScore"
      >
        SportScore
      </a>
    </p>
  );
}
