"use client";

import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { FootballIcon } from "@/components/fantasy/football-icon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { AppLanguage, LocalizedText } from "@/lib/competition-types";
import { selectLiveMatchEvents } from "@/lib/live-scores/event-priority";
import {
  fixtureKey,
  type LiveMatchEvent,
  type LiveScore,
} from "@/lib/live-scores/model";
import { POLL_INTERVAL_MS } from "@/lib/live-scores/poll";
import {
  findThscoreMatchId,
  type ProviderFixture,
} from "@/lib/live-scores/providers";
import { withRequestTimeout } from "@/lib/live-scores/request-signal";
import type { LiveProvider } from "@/lib/live-scores/sources";
import { cn } from "@/lib/utils";

const eventLabels = {
  goal: { th: "ทำประตู", en: "Goal" },
  "yellow-card": { th: "ใบเหลือง", en: "Yellow card" },
  "red-card": { th: "ใบแดง", en: "Red card" },
} satisfies Record<LiveMatchEvent["kind"], LocalizedText>;

const eventDetailLabels = {
  "own-goal": { th: "เข้าประตูตัวเอง", en: "Own goal" },
  penalty: { th: "ประตูจากจุดโทษ", en: "Penalty goal" },
  "second-yellow": { th: "ใบเหลืองที่สอง", en: "Second yellow card" },
} satisfies Record<NonNullable<LiveMatchEvent["detail"]>, LocalizedText>;

type DialogScore = Pick<
  LiveScore,
  | "phase"
  | "home"
  | "away"
  | "homePens"
  | "awayPens"
  | "events"
  | "eventsSource"
>;

type EventResult = {
  key: string;
  flashscore?: readonly LiveMatchEvent[];
  fotmob?: readonly LiveMatchEvent[];
  thscore?: readonly LiveMatchEvent[];
};

async function readThscoreReport(
  fixture: ProviderFixture,
  signal: AbortSignal,
  knownId: string | undefined,
) {
  const matchId = knownId ?? (await findThscoreMatchId(fixture, signal));
  if (!matchId || signal.aborted) return;
  const { readThscoreEvents } =
    await import("@/lib/live-scores/thscore-events");
  const events = await readThscoreEvents(matchId, signal);
  return { matchId, events };
}

function useSupplementalEvents(
  fixture: ProviderFixture | undefined,
  enabled: readonly LiveProvider[],
  open: boolean,
) {
  const flashscoreEnabled = enabled.includes("flashscore");
  const fotMobEnabled = enabled.includes("fotmob");
  const thscoreEnabled = enabled.includes("thscore");
  const key =
    fixture && (flashscoreEnabled || fotMobEnabled || thscoreEnabled)
      ? JSON.stringify([
          fixtureKey(fixture),
          flashscoreEnabled,
          fotMobEnabled,
          thscoreEnabled,
        ])
      : undefined;
  const [result, setResult] = useState<EventResult>();
  const read = useEffectEvent(
    (signal: AbortSignal, knownThscoreId?: string) => {
      if (!fixture) return;
      return Promise.allSettled([
        flashscoreEnabled
          ? import("@/lib/live-scores/extra-scores").then(
              ({ readFlashscoreEvents }) =>
                readFlashscoreEvents(fixture, signal),
            )
          : null,
        fotMobEnabled
          ? import("@/lib/live-scores/extra-pages").then(
              ({ readFotMobEvents }) => readFotMobEvents(fixture, signal),
            )
          : null,
        thscoreEnabled
          ? readThscoreReport(fixture, signal, knownThscoreId)
          : undefined,
      ]);
    },
  );

  useEffect(() => {
    if (!open || !key) return;
    const reportKey = key;
    let thscoreMatchId: string | undefined;
    let active: AbortController | undefined;
    let nextPoll: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      if (document.hidden) return;
      const controller = new AbortController();
      active = controller;
      const signal = withRequestTimeout(controller.signal, 8000);
      const reports = await read(signal, thscoreMatchId);
      if (controller.signal.aborted || !reports) return;
      const [flashscore, fotmob, thscore] = reports;
      const thscoreReport =
        thscore.status === "fulfilled" ? thscore.value : undefined;
      thscoreMatchId ??= thscoreReport?.matchId;
      setResult({
        key: reportKey,
        flashscore:
          flashscore.status === "fulfilled"
            ? (flashscore.value ?? undefined)
            : undefined,
        fotmob:
          fotmob.status === "fulfilled"
            ? (fotmob.value ?? undefined)
            : undefined,
        thscore: thscoreReport?.events ?? undefined,
      });
      nextPoll = setTimeout(poll, POLL_INTERVAL_MS);
    };

    const stop = () => {
      active?.abort();
      clearTimeout(nextPoll);
    };
    const handleVisibility = () => {
      stop();
      void poll();
    };

    void poll();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      stop();
    };
  }, [key, open]);

  return {
    reports: result?.key === key ? result : undefined,
    canRead: Boolean(key),
  };
}

export function LiveMatchDialog({
  children,
  className,
  home,
  away,
  language,
  score,
  fixture,
  enabled,
}: {
  children: ReactNode;
  className: string;
  home: string;
  away: string;
  language: AppLanguage;
  score: DialogScore;
  fixture?: ProviderFixture;
  enabled: readonly LiveProvider[];
}) {
  const text = (th: string, en: string) => (language === "th" ? th : en);
  const title =
    score.phase === "finished"
      ? text("เหตุการณ์การแข่งขัน", "Match events")
      : text("เหตุการณ์สด", "Live match events");
  const scoreline = `${home} ${score.home}–${score.away} ${away}`;
  const [open, setOpen] = useState(false);
  const { reports, canRead } = useSupplementalEvents(fixture, enabled, open);
  const events = selectLiveMatchEvents(score, reports ?? {});

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button
            type="button"
            className={cn(
              "w-full cursor-pointer text-left hover:bg-[var(--warm)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              className,
            )}
            aria-label={text(
              `ดูเหตุการณ์การแข่งขัน ${scoreline}`,
              `View match events for ${scoreline}`,
            )}
          />
        }
      >
        {children}
      </DialogTrigger>
      <DialogContent
        mobileLayout="sheet"
        className="product-dialog fixture-match-dialog"
        closeClassName="modal-close"
        closeLabel={text("ปิดเหตุการณ์การแข่งขัน", "Close match events")}
      >
        <DialogHeader className="fixture-match-heading">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            {text(
              "รายชื่อผู้ทำประตูและผู้ได้รับใบเหลืองหรือใบแดง",
              "Goalscorers and players shown yellow or red cards.",
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="fixture-match-scoreboard">
          <div className="fixture-match-team">
            <strong>{home}</strong>
          </div>
          <div className="fixture-match-score">
            <strong>
              {score.home}–{score.away}
            </strong>
            {score.homePens !== undefined && score.awayPens !== undefined && (
              <small>
                {text("จุดโทษ", "Pens")} {score.homePens}–{score.awayPens}
              </small>
            )}
          </div>
          <div className="fixture-match-team is-away">
            <strong>{away}</strong>
          </div>
        </div>

        <section className="fixture-match-section" aria-live="polite">
          <h3>{text("ประตูและใบลงโทษ", "Goals and cards")}</h3>
          {events.length ? (
            <ol className="fixture-match-events">
              {events.map((event) => (
                <li
                  key={event.id}
                  className={
                    event.team === "away"
                      ? "flex-row-reverse text-right"
                      : "text-left"
                  }
                >
                  {event.kind === "goal" ? (
                    <FootballIcon size={15} aria-hidden="true" />
                  ) : (
                    <span className="fixture-match-cards" aria-hidden="true">
                      <span
                        className={cn(
                          "match-card",
                          event.kind === "yellow-card" ? "is-yellow" : "is-red",
                        )}
                      />
                    </span>
                  )}
                  <span>
                    <strong>
                      {event.player.trim() ||
                        text("ไม่ระบุชื่อ", "Player not reported")}
                    </strong>
                    <small className="block">
                      {event.minute && `${event.minute}′ · `}
                      {
                        (event.detail
                          ? eventDetailLabels[event.detail]
                          : eventLabels[event.kind])[language]
                      }
                      <span className="sr-only">
                        {event.team === "home"
                          ? text(" · ทีมเหย้า", " · Home team")
                          : text(" · ทีมเยือน", " · Away team")}
                      </span>
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          ) : canRead && reports === undefined ? (
            <p className="fixture-match-empty">
              {text("กำลังโหลดเหตุการณ์…", "Loading match events…")}
            </p>
          ) : (
            <p className="fixture-match-empty">
              {text(
                "ยังไม่มีรายงานผู้ทำประตูหรือผู้ได้รับใบเหลืองและใบแดงสำหรับคู่นี้",
                "No goalscorers or card recipients have been reported for this match yet.",
              )}
            </p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
