"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import type { getAdminStandingsCatalog } from "@/data/standings-catalog";
import type { LocalizedText } from "@/lib/competition-types";
import { AdminActionButton } from "../admin-action-button";
import { AdminNotice } from "../components";
import admin from "../admin.module.css";
import { importStandingsAction } from "./actions";
import styles from "./catalog.module.css";

type Competition = Awaited<ReturnType<typeof getAdminStandingsCatalog>>[number];
type Season = Competition["seasons"][number];

const sample = {
  groups: [
    {
      id: "table",
      rows: [
        {
          nameTh: "สโมสรตัวอย่าง",
          nameEn: "Example Club",
          abbreviation: "EXC",
          played: 1,
          won: 1,
          drawn: 0,
          lost: 0,
          goalsFor: 2,
          goalsAgainst: 1,
          points: 3,
        },
      ],
    },
  ],
};

export function SnapshotEditor({
  competition,
  season,
}: {
  competition: Competition;
  season: Season;
}) {
  const { translate: t, language } = useLanguage();
  const { setNavigationBlocked } = useNavigationBlocker();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<FormData | null>(null);
  const [result, setResult] = useState<
    { success: true } | { success: false; message: LocalizedText } | null
  >(null);
  const [draft, setDraft] = useState<{ revision: string | null } | null>(null);
  const [snapshot, setSnapshot] = useState("");
  const dirty = draft !== null || pending;
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setNavigationBlocked(dirty);
    return () => setNavigationBlocked(false);
  }, [dirty, setNavigationBlocked]);

  useEffect(() => {
    if (!dirty) return;
    function keepEdits(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", keepEdits);
    return () => window.removeEventListener("beforeunload", keepEdits);
  }, [dirty]);

  const updatedLabel = season.updatedAt
    ? new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok",
      }).format(new Date(season.updatedAt))
    : null;

  function save() {
    if (!confirming || pending) return;
    const revision = draft === null ? season.updatedAt : draft.revision;
    startTransition(async () => {
      try {
        const response = await importStandingsAction(
          competition.slug,
          season.slug,
          revision,
          confirming,
        );
        if (response.ok) {
          formRef.current?.reset();
          setSnapshot("");
          setDraft(null);
          setResult({ success: true });
        } else {
          setResult({ success: false, message: response.message });
        }
      } catch {
        setResult({
          success: false,
          message: {
            th: "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง",
            en: "Could not save. Please try again.",
          },
        });
      } finally {
        setConfirming(null);
      }
    });
  }

  return (
    <section
      className={`${admin.panel} ${styles.snapshot}`}
      aria-labelledby="snapshot-title"
    >
      <h2 id="snapshot-title">{t("นำเข้าตารางคะแนน")}</h2>
      {updatedLabel && season.updatedAt ? (
        <dl className={styles.metadata}>
          <div>
            <dt>{t("อัปเดตล่าสุด")}</dt>
            <dd>
              <time dateTime={season.updatedAt}>{updatedLabel}</time>
            </dd>
          </div>
          <div>
            <dt>{t("จำนวนทีมในตาราง")}</dt>
            <dd>{season.rowCount}</dd>
          </div>
          {season.sourceUrl ? (
            <div>
              <dt>{t("ลิงก์แหล่งข้อมูล")}</dt>
              <dd>
                <a
                  className={admin.link}
                  href={season.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("เปิดแหล่งข้อมูล")}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <p className={admin.hint}>{t("ยังไม่มีข้อมูลตารางคะแนน")}</p>
      )}
      <form
        ref={formRef}
        className={styles.form}
        aria-busy={pending}
        onChange={() => {
          if (!draft) setDraft({ revision: season.updatedAt });
          if (result) setResult(null);
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending) setConfirming(new FormData(event.currentTarget));
        }}
      >
        <fieldset className={styles.fields} disabled={pending}>
          <label className={styles.field}>
            {t("ลิงก์แหล่งข้อมูล")}
            <Input
              type="url"
              name="sourceUrl"
              defaultValue={season.sourceUrl ?? ""}
              placeholder="https://"
              required
            />
          </label>
          <div className={styles.field}>
            <label htmlFor="standings-json">
              {t("ข้อมูลตารางคะแนน (JSON)")}
            </label>
            <textarea
              id="standings-json"
              className={styles.json}
              name="snapshot"
              rows={10}
              value={snapshot}
              onChange={(event) => setSnapshot(event.target.value)}
              aria-describedby="standings-json-hint"
              autoCapitalize="off"
              spellCheck={false}
              required
            />
            <span id="standings-json-hint" className={admin.hint}>
              {t(
                "วางข้อมูลครบทุกทีมในแต่ละกลุ่มตามลำดับอันดับที่แสดงในแหล่งข้อมูล",
              )}
            </span>
          </div>
        </fieldset>
        <Accordion>
          <AccordionItem>
            <AccordionTrigger>
              {t("ดูตัวอย่าง JSON สำหรับตารางเดียว")}
            </AccordionTrigger>
            <AccordionContent>
              <p className={admin.hint}>
                {t(
                  "สำหรับรายการที่มีหลายตาราง ให้เพิ่มแต่ละกลุ่มใน groups และระบุ id, nameTh และ nameEn ของกลุ่ม",
                )}
              </p>
              <pre className={styles.example} data-localize="off">
                {JSON.stringify(sample, null, 2)}
              </pre>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        {result ? (
          <div role={result.success ? "status" : undefined}>
            <AdminNotice tone={result.success ? "success" : "danger"}>
              {result.success
                ? t("บันทึกตารางคะแนนแล้ว")
                : result.message[language]}
            </AdminNotice>
          </div>
        ) : null}
        <div className={admin.actions}>
          <AdminActionButton
            pending={pending}
            pendingLabel="กำลังบันทึกตารางคะแนน…"
            disabled={!snapshot.trim()}
          >
            ตรวจและบันทึกตาราง
          </AdminActionButton>
        </div>
      </form>
      <AlertDialog
        open={Boolean(confirming)}
        onOpenChange={(open) => !open && !pending && setConfirming(null)}
      >
        <AlertDialogContent className="product-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ยืนยันการบันทึกตาราง")}</AlertDialogTitle>
            <AlertDialogDescription>
              <strong data-localize="off">
                {competition.name[language]} · {season.label}
              </strong>
              <br />
              {t("ข้อมูลที่ส่งจะแทนที่ตารางเดิมทั้งชุดเมื่อผ่านการตรวจสอบ")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="modal-actions border-t-0">
            <AlertDialogCancel disabled={pending}>
              {t("กลับไปแก้ไขข้อมูลตาราง")}
            </AlertDialogCancel>
            <AdminActionButton
              type="button"
              pending={pending}
              pendingLabel="กำลังบันทึกตารางคะแนน…"
              onClick={save}
            >
              ยืนยันการแทนที่ตาราง
            </AdminActionButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
