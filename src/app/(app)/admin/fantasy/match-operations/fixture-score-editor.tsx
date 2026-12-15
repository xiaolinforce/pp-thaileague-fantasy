"use client";

import { useEffect, useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MAX_MATCH_SCORE } from "@/lib/fantasy/fixture-score";
import { AdminActionButton } from "../admin-action-button";
import { AdminNotice } from "../components";
import styles from "../admin.module.css";
import { publishFixtureScoreAction } from "./actions";

export function FixtureScoreEditor({
  fixtureId,
  fixtureName,
  revision,
  homeScore,
  awayScore,
  awaitingMatchImport,
}: {
  fixtureId: string;
  fixtureName: { th: string; en: string };
  revision: string;
  homeScore: number | null;
  awayScore: number | null;
  awaitingMatchImport: boolean;
}) {
  const { language } = useLanguage();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<{
    homeScore: string;
    awayScore: string;
    revision: string;
  } | null>(null);
  const [problem, setProblem] = useState<{ th: string; en: string } | null>(
    null,
  );
  const [saved, setSaved] = useState(false);
  const [review, setReview] = useState<{
    data: FormData;
    revision: string;
  } | null>(null);
  const { setNavigationBlocked } = useNavigationBlocker();
  const label = (th: string, en: string) => (language === "th" ? th : en);
  const values = draft ?? {
    homeScore: String(homeScore ?? ""),
    awayScore: String(awayScore ?? ""),
  };
  const dirty =
    values.homeScore !== String(homeScore ?? "") ||
    values.awayScore !== String(awayScore ?? "");
  useEffect(() => {
    if (!dirty && !pending) return;
    setNavigationBlocked(true);
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      setNavigationBlocked(false);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, pending, setNavigationBlocked]);

  function publish() {
    if (!review || pending) return;
    setReview(null);
    startTransition(async () => {
      try {
        const result = await publishFixtureScoreAction(
          fixtureId,
          review.revision,
          review.data,
        );
        if (result.ok) {
          setDraft(null);
          setSaved(true);
        } else {
          setProblem(result.message);
        }
      } catch {
        setProblem({
          th: "ตรวจสอบการเชื่อมต่อและสิทธิ์บัญชี แล้วลองเผยแพร่อีกครั้ง",
          en: "Check your connection and access, then try publishing again.",
        });
      }
    });
  }

  function edit(name: "homeScore" | "awayScore", value: string) {
    setDraft({
      ...values,
      [name]: value,
      revision: draft?.revision ?? revision,
    });
    setProblem(null);
    setSaved(false);
  }

  return (
    <section
      className={styles.panel}
      aria-labelledby="fixture-score"
      data-localize="off"
    >
      <h2 id="fixture-score">{label("สกอร์จบเกม", "Full-time score")}</h2>
      <p className={styles.hint}>
        {label(
          "เผยแพร่ผลจบเกมบนหน้าโปรแกรมไทยลีก เหตุการณ์และคะแนนแฟนตาซีนำเข้าได้ภายหลัง",
          "Publish the full-time result on Thai League Fixtures. Import events and Fantasy points later.",
        )}
      </p>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          setProblem(null);
          setSaved(false);
          setReview({
            data: new FormData(event.currentTarget),
            revision: draft?.revision ?? revision,
          });
        }}
      >
        <div className="grid max-w-sm grid-cols-2 gap-3">
          {(
            [
              ["homeScore", "ประตูเจ้าบ้าน", "Home goals"],
              ["awayScore", "ประตูทีมเยือน", "Away goals"],
            ] as const
          ).map(([name, th, en]) => (
            <label key={name} className="grid min-w-0 gap-2 text-sm">
              <span>{label(th, en)}</span>
              <Input
                type="number"
                dir="ltr"
                inputMode="numeric"
                name={name}
                min={0}
                max={MAX_MATCH_SCORE}
                step={1}
                required
                disabled={pending}
                className="min-h-10"
                value={values[name]}
                onChange={(event) => edit(name, event.target.value)}
              />
            </label>
          ))}
        </div>
        <div className={styles.actions}>
          <AdminActionButton pending={pending}>
            <span>
              {awaitingMatchImport
                ? label("เผยแพร่สกอร์ที่แก้ไข", "Publish corrected score")
                : label("เผยแพร่สกอร์จบเกม", "Publish full-time score")}
            </span>
          </AdminActionButton>
        </div>
        {problem && (
          <AdminNotice tone="danger">{problem[language]}</AdminNotice>
        )}
        <div role="status" className={saved ? undefined : "sr-only"}>
          {saved && (
            <AdminNotice tone="success">
              {label(
                "เผยแพร่สกอร์บนหน้าโปรแกรมไทยลีกแล้ว",
                "Score published on Thai League Fixtures.",
              )}
            </AdminNotice>
          )}
        </div>
      </form>
      <Dialog
        open={!!review}
        onOpenChange={(open) => {
          if (!open) setReview(null);
        }}
      >
        <DialogContent
          className="product-dialog"
          closeLabel={label("ปิด", "Close")}
          data-localize="off"
        >
          <DialogHeader>
            <DialogTitle>
              {label("ตรวจสอบสกอร์จบเกม", "Review full-time score")}
            </DialogTitle>
            <DialogDescription>
              {label(
                "ผู้เล่นจะเห็นผลนี้บนหน้าโปรแกรมไทยลีกทันทีที่ยืนยัน",
                "This result will appear on Thai League Fixtures as soon as you confirm.",
              )}
            </DialogDescription>
          </DialogHeader>
          {review && (
            <div className="grid gap-2">
              <strong>{fixtureName[language]}</strong>
              <span>
                {label("สกอร์เดิม", "Previous score")} · {homeScore ?? "–"} :{" "}
                {awayScore ?? "–"}
              </span>
              <strong>
                {label("สกอร์ใหม่", "New score")} ·{" "}
                {String(review.data.get("homeScore"))} :{" "}
                {String(review.data.get("awayScore"))}
              </strong>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReview(null)}>
              {label("ยกเลิก", "Cancel")}
            </Button>
            <Button onClick={publish}>
              {label("ยืนยันการเผยแพร่", "Confirm publication")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
