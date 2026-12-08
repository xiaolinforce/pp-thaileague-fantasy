"use client";

import { Goal } from "lucide-react";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { AppLanguage, LocalizedText } from "@/lib/competition-types";
import {
  fixtureKey,
  type LiveMatchEvent,
  type LiveScore,
} from "@/lib/live-scores/model";
import { POLL_INTERVAL_MS } from "@/lib/live-scores/poll";
import type { ProviderFixture } from "@/lib/live-scores/providers";
import { providerNames, providerSites } from "@/lib/live-scores/sources";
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
  fixtureKey: string;
  events: readonly LiveMatchEvent[] | null;
};

function useFlashscoreEvents(
  fixture: ProviderFixture | undefined,
  open: boolean,
) {
  const key = fixture ? fixtureKey(fixture) : undefined;
  const [result, setResult] = useState<EventResult>();
  const readEvents = useEffectEvent(async (signal: AbortSignal) => {
    if (!fixture) return null;
    const { readFlashscoreEvents } =
      await import("@/lib/live-scores/extra-scores");
    return signal.aborted ? null : readFlashscoreEvents(fixture, signal);
  });

  useEffect(() => {
    if (!key || !open) return;
    let active: AbortController | undefined;
    let nextPoll: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      if (document.hidden) return;
      const controller = new AbortController();
      active = controller;
      let events: EventResult["events"] = null;
      try {
        events = await readEvents(
          AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        );
      } catch {
        // A failed lookup can be retried on the next poll.
      }
      if (controller.signal.aborted) return;
      setResult({ fixtureKey: key, events });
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

  return result?.fixtureKey === key ? result : undefined;
}

function eventMinute(event: LiveMatchEvent) {
  if (!event.minute) return Infinity;
  const [minute, stoppage = "0"] = event.minute.split("+");
  return Number(minute) * 100 + Number(stoppage);
}

function chooseEvents(
  score: DialogScore,
  supplemental: readonly LiveMatchEvent[],
) {
  const primary =
    score.eventsSource === "sportscore" ? (score.events ?? []) : [];
  const events: LiveMatchEvent[] = [];
  const sources = new Set<"sportscore" | "flashscore">();

  // Keep a single report per kind so differences in player or minute spelling
  // cannot duplicate an incident from the two sources.
  for (const kind of Object.keys(eventLabels)) {
    const sportscore = primary.filter((event) => event.kind === kind);
    const flashscore = supplemental.filter(
      (event) => event.kind === kind && event.player.trim(),
    );
    if (
      kind === "goal" &&
      (flashscore.filter((event) => event.team === "home").length >
        score.home ||
        flashscore.filter((event) => event.team === "away").length > score.away)
    ) {
      flashscore.length = 0;
    }
    const namedPrimary = sportscore.filter((event) =>
      event.player.trim(),
    ).length;
    const useFlashscore = flashscore.length > namedPrimary;
    const chosen = useFlashscore ? flashscore : sportscore;
    if (!chosen.length) continue;
    events.push(...chosen);
    sources.add(useFlashscore ? "flashscore" : "sportscore");
  }

  return {
    events: events.sort((a, b) => eventMinute(a) - eventMinute(b)),
    providers: (["sportscore", "flashscore"] as const).filter((source) =>
      sources.has(source),
    ),
  };
}

export function LiveMatchDialog({
  children,
  className,
  home,
  away,
  language,
  score,
  flashscoreFixture,
}: {
  children: ReactNode;
  className: string;
  home: string;
  away: string;
  language: AppLanguage;
  score: DialogScore;
  flashscoreFixture?: ProviderFixture;
}) {
  const text = (th: string, en: string) => (language === "th" ? th : en);
  const title =
    score.phase === "finished"
      ? text("เหตุการณ์การแข่งขัน", "Match events")
      : text("เหตุการณ์สด", "Live match events");
  const scoreline = `${home} ${score.home}–${score.away} ${away}`;
  const [open, setOpen] = useState(false);
  const fallback = useFlashscoreEvents(flashscoreFixture, open);
  const { events, providers } = chooseEvents(score, fallback?.events ?? []);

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
                    <Goal size={15} aria-hidden="true" />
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
                      }{" "}
                      · {event.team === "home" ? home : away}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          ) : flashscoreFixture && fallback === undefined ? (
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
          {providers.length > 0 && (
            <p className="fixture-score-source text-xs text-[var(--muted)]">
              {text("ข้อมูลเหตุการณ์จาก ", "Match events from ")}
              {providers.map((provider, index) => (
                <span key={provider}>
                  {index > 0 && " · "}
                  <a href={providerSites[provider]}>
                    {providerNames[provider]}
                  </a>
                </span>
              ))}
            </p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
