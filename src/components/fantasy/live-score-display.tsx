import type { AppLanguage, LocalizedText } from "@/lib/competition-types";
import type { LiveScore } from "@/lib/live-scores/model";

const phaseLabels = {
  live: { th: "สด", en: "Live" },
  "second-half": { th: "ครึ่งหลัง", en: "2nd half" },
  halftime: { th: "พักครึ่ง", en: "Half-time" },
  "extra-time": { th: "ต่อเวลา", en: "Extra time" },
  "extra-halftime": { th: "พักต่อเวลา", en: "ET break" },
  penalties: { th: "ดวลจุดโทษ", en: "Shootout" },
  finished: { th: "จบเกม", en: "Full time" },
} satisfies Record<LiveScore["phase"], LocalizedText>;

export function LiveScoreDisplay({
  score,
  language,
}: {
  score: LiveScore;
  language: AppLanguage;
}) {
  const showMinute =
    score.minute !== undefined &&
    ["live", "second-half", "extra-time"].includes(score.phase);
  return (
    <>
      {score.home}–{score.away}
      <small className="fixture-score-phase">
        {phaseLabels[score.phase][language]}
        {showMinute && ` ${score.minute}′`}
      </small>
      {score.homePens !== undefined && score.awayPens !== undefined && (
        <small className="fixture-score-phase">
          {language === "th" ? "จุดโทษ" : "Pens"} {score.homePens}–
          {score.awayPens}
        </small>
      )}
    </>
  );
}

export function LiveScoreAttribution() {
  return (
    <p className="fixture-score-attribution" lang="en">
      <a
        href="https://sportscore.com/"
        rel="dofollow"
        title="Sports data by SportScore"
      >
        Powered by SportScore
      </a>
    </p>
  );
}
