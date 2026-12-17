"use client";

import { useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { LiveScoreDisplay } from "@/components/fantasy/live-score-display";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { LocalizedText } from "@/lib/competition-types";
import type { ScoreCheckReason } from "@/lib/live-scores/inspection";
import { providerNames } from "@/lib/live-scores/sources";
import { BANGKOK_TIME_ZONE } from "@/lib/thai-football-month";
import { teamAliasesPath } from "../live-scores/teams/copy";
import { checkThaiFootballScore } from "./check-score";

const reasonLabels = {
  disabled: { th: "ยังไม่ได้เปิดใช้แหล่งนี้", en: "Source disabled" },
  "unsupported-competition": {
    th: "พบแมตช์ในฟีด แต่ตัวอ่านสกอร์ยังไม่รองรับรายการนี้",
    en: "Match found, but the score reader does not support this competition",
  },
  "missing-kickoff": {
    th: "ยังไม่มีเวลาเริ่มแข่งที่ยืนยันแล้ว",
    en: "No confirmed kick-off",
  },
  "team-mismatch": {
    th: "พบคู่ที่อาจตรงกัน แต่ชื่อหรือรหัสทีมยังไม่ตรง",
    en: "Possible fixture found, but a team name or ID differs",
  },
  "awaiting-kickoff": {
    th: "จับคู่แมตช์ได้ รอเวลาเริ่มแข่ง",
    en: "Fixture matched, awaiting kick-off",
  },
  "provider-scheduled": {
    th: "แหล่งข้อมูลระบุว่ายังไม่เริ่มแข่ง",
    en: "Source reports match has not started",
  },
  "provider-postponed": {
    th: "แหล่งข้อมูลระบุว่าเลื่อนแข่ง",
    en: "Source reports postponement",
  },
  "provider-cancelled": {
    th: "แหล่งข้อมูลระบุว่ายกเลิกแข่ง",
    en: "Source reports cancellation",
  },
  "score-reported": {
    th: "จับคู่และอ่านสกอร์ได้",
    en: "Fixture matched and score read",
  },
  "outside-live-window": {
    th: "พบสกอร์ แต่นอกช่วงแสดงสกอร์สด",
    en: "Score found outside the live display window",
  },
  "score-rejected": {
    th: "พบสกอร์ แต่เวลาอัปเดตหรือสถานะยังไม่ผ่านการตรวจ",
    en: "Score found, but its timestamp or status failed validation",
  },
  "unconfirmed-phase": {
    th: "พบสกอร์ แต่ต้องใช้สถานะการแข่งจากอีกแหล่ง",
    en: "Score needs match status from another source",
  },
  aborted: { th: "การอ่านข้อมูลถูกยกเลิก", en: "Request cancelled" },
  "ambiguous-match": {
    th: "พบหลายคู่ที่อาจตรงกัน",
    en: "Multiple possible matches",
  },
  "discovery-backoff": {
    th: "ระบบพักการค้นหาชั่วคราว",
    en: "Fixture lookup temporarily paused",
  },
  "http-error": {
    th: "แหล่งข้อมูลตอบกลับด้วยข้อผิดพลาด",
    en: "Source returned an HTTP error",
  },
  "invalid-json": {
    th: "อ่านข้อมูล JSON จากแหล่งนี้ไม่ได้",
    en: "Unreadable JSON response",
  },
  "invalid-payload": {
    th: "รูปแบบข้อมูลไม่ตรงกับที่ตัวอ่านรองรับ",
    en: "Unexpected response format",
  },
  "invalid-score": {
    th: "ข้อมูลสกอร์ไม่ครบหรือตรวจยืนยันไม่ได้",
    en: "Incomplete or unverified score",
  },
  "match-mismatch": {
    th: "รายละเอียดแมตช์ไม่ตรงกับโปรแกรม",
    en: "Fixture details do not match the calendar",
  },
  "match-not-found": {
    th: "ไม่พบแมตช์ที่ตรงกับโปรแกรมในข้อมูลที่ตรวจ",
    en: "No matching fixture in the data checked",
  },
  "missing-team-identity": {
    th: "ขาดข้อมูลชื่อทีมสำหรับค้นหา",
    en: "Team identity missing for lookup",
  },
  "network-error": { th: "ติดต่อแหล่งข้อมูลไม่ได้", en: "Source unreachable" },
  "no-playing-phase": {
    th: "ยังไม่มีสถานะการแข่งขันที่ใช้แสดงสกอร์ได้",
    en: "No usable match status for live display",
  },
  "rate-limit-backoff": {
    th: "แหล่งข้อมูลจำกัดจำนวนคำขอชั่วคราว",
    en: "Source is temporarily rate-limited",
  },
  "search-unavailable": {
    th: "ฟีดนี้ยังค้นหาแมตช์สำหรับวันหรือรายการนี้ไม่ได้",
    en: "This feed cannot be searched for this date or competition",
  },
  "stale-data": {
    th: "ข้อมูลเก่าเกินช่วงแสดงสกอร์สด",
    en: "Data is too old for live display",
  },
  timeout: { th: "แหล่งข้อมูลใช้เวลาตอบนานเกินกำหนด", en: "Source timed out" },
  "unexpected-error": {
    th: "ตรวจแหล่งนี้ไม่สำเร็จ",
    en: "Could not check this source",
  },
} satisfies Record<ScoreCheckReason, LocalizedText>;

const copy = {
  th: {
    title: "ตรวจสกอร์แมตช์นี้",
    close: "ปิด",
    description:
      "ค้นหาแมตช์ที่บันทึกไว้ในแต่ละแหล่งที่เปิดใช้ แล้วตรวจว่าสามารถอ่านสกอร์ได้หรือไม่",
    pending: "กำลังค้นหาแมตช์ในแหล่งสกอร์สด…",
    failed: "ตรวจสกอร์ไม่สำเร็จ กรุณาลองอีกครั้ง",
    missing: "ไม่พบแมตช์ที่บันทึกไว้ กรุณาโหลดหน้าใหม่",
    checkedAt: "ตรวจเมื่อ (เวลาไทย)",
    sourceTime: "ข้อมูล ณ (เวลาไทย)",
    readTime: "อ่านฟีดเมื่อ (เวลาไทย)",
    sourceTeams: "ทีมในฟีด",
    scoreDifference:
      "แหล่งที่อ่านสกอร์ได้รายงานสกอร์ต่างกัน ตรวจหลักฐานก่อนดำเนินการ",
    fullTime: "จบการแข่งขัน",
    retry: "ตรวจอีกครั้ง",
    aliases: "ไปหน้าแก้ชื่อเทียบทีม",
  },
  en: {
    title: "Check match score",
    close: "Close",
    description:
      "Find the saved fixture in each enabled source, then check if the score can be read.",
    pending: "Looking up the fixture in each source…",
    failed: "Could not check the score. Please try again.",
    missing: "The saved fixture could not be found. Reload the page.",
    checkedAt: "Checked at (Thailand time)",
    sourceTime: "Data as of (Thailand time)",
    readTime: "Feed read at (Thailand time)",
    sourceTeams: "Teams in feed",
    scoreDifference:
      "Sources report different scores. Review the evidence before making changes.",
    fullTime: "Full time",
    retry: "Check again",
    aliases: "Edit team aliases",
  },
};

type CheckResult = NonNullable<
  Awaited<ReturnType<typeof checkThaiFootballScore>>
>;

export function ScoreCheckDialog({
  id,
  matchup,
}: {
  id: string;
  matchup?: LocalizedText;
}) {
  const { language } = useLanguage();
  const labels = copy[language];
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<"missing" | "failed" | null>(null);
  const [pending, startTransition] = useTransition();
  const time = new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: BANGKOK_TIME_ZONE,
  });

  function check() {
    if (pending) return;
    setResult(null);
    setError(null);
    startTransition(async () => {
      try {
        const updated = await checkThaiFootballScore(id);
        if (updated) setResult(updated);
        else setError("missing");
      } catch {
        setError("failed");
      }
    });
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) check();
      }}
    >
      <DialogTrigger render={<Button variant="outline" type="button" />}>
        {labels.title}
      </DialogTrigger>
      <DialogContent
        mobileLayout="sheet"
        className="tablet:max-h-[calc(100dvh-2rem)] tablet:max-w-xl tablet:overflow-y-auto"
        closeLabel={labels.close}
        data-localize="off"
      >
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>
            {matchup && (
              <strong className="block text-foreground">
                {matchup[language]}
              </strong>
            )}
            {labels.description}
          </DialogDescription>
        </DialogHeader>

        {pending && <p role="status">{labels.pending}</p>}
        <div aria-busy={pending}>
          {error && <p role="alert">{labels[error]}</p>}
          {result && (
            <>
              <p role="status" className="text-muted-foreground">
                {labels.checkedAt}{" "}
                <time dateTime={new Date(result.checkedAt).toISOString()}>
                  {time.format(result.checkedAt)}
                </time>
              </p>
              {result.scoresDiffer && (
                <p className="mt-2 font-medium">{labels.scoreDifference}</p>
              )}
              <ul className="mt-2 divide-y divide-border">
                {result.feeds.map(
                  ({ provider, reason, httpStatus, match, score }) => {
                    const observedAt = score?.observedAt ?? match?.observedAt;
                    const timestampLabel = [
                      "sportscore",
                      "thscore",
                      "halascore",
                    ].includes(provider)
                      ? labels.sourceTime
                      : labels.readTime;
                    return (
                      <li key={provider} className="grid gap-1 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <h3 className="font-semibold">
                            {providerNames[provider]}
                          </h3>
                          {score && (
                            <span className="inline-flex flex-wrap items-center gap-2 font-medium tabular-nums">
                              {score.phase === "finished" && (
                                <span>{labels.fullTime}</span>
                              )}
                              <LiveScoreDisplay
                                score={score}
                                language={language}
                              />
                            </span>
                          )}
                        </div>
                        <p>
                          {reasonLabels[reason][language]}
                          {httpStatus && ` (HTTP ${httpStatus})`}
                        </p>
                        {match && (
                          <p className="text-muted-foreground wrap-anywhere">
                            {labels.sourceTeams}{" "}
                            <bdi>
                              {match.home}
                              {match.homeId && ` (${match.homeId})`}
                            </bdi>{" "}
                            ·{" "}
                            <bdi>
                              {match.away}
                              {match.awayId && ` (${match.awayId})`}
                            </bdi>
                          </p>
                        )}
                        {observedAt !== undefined && (
                          <p className="text-muted-foreground">
                            {timestampLabel}{" "}
                            <time dateTime={new Date(observedAt).toISOString()}>
                              {time.format(observedAt)}
                            </time>
                          </p>
                        )}
                      </li>
                    );
                  },
                )}
              </ul>
            </>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            type="button"
            onClick={check}
            disabled={pending || error === "missing"}
          >
            {labels.retry}
          </Button>
          <a
            className={buttonVariants({ variant: "link" })}
            href={teamAliasesPath}
            target="_blank"
            rel="noopener"
          >
            {labels.aliases}
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
