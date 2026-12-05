"use client";

import { useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { Input } from "@/components/ui/input";
import { MAX_MATCH_SCORE } from "@/lib/fantasy/fixture-score";
import { AdminActionButton } from "../admin-action-button";
import { AdminNotice } from "../components";
import styles from "../admin.module.css";
import { publishFixtureScoreAction } from "./actions";

export function FixtureScoreEditor({
  fixtureId,
  revision,
  homeScore,
  awayScore,
  awaitingMatchImport,
}: {
  fixtureId: string;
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
  const label = (th: string, en: string) => (language === "th" ? th : en);
  const values = draft ?? {
    homeScore: String(homeScore ?? ""),
    awayScore: String(awayScore ?? ""),
  };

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
          const formData = new FormData(event.currentTarget);
          setProblem(null);
          setSaved(false);
          startTransition(async () => {
            try {
              const result = await publishFixtureScoreAction(
                fixtureId,
                draft?.revision ?? revision,
                formData,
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
    </section>
  );
}
