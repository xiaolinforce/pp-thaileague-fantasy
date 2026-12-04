"use client";

import { useEffect, useState, useTransition } from "react";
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

const exampleTeam = {
  nameTh: "สโมสรตัวอย่าง เอ",
  nameEn: "Example Club A",
  abbreviation: "EXA",
  played: 1,
  won: 1,
  drawn: 0,
  lost: 0,
  goalsFor: 2,
  goalsAgainst: 1,
  points: 3,
};

const examples = [
  {
    id: "single",
    label: "ตัวอย่าง JSON สำหรับตารางเดียว",
    data: { rows: [exampleTeam] },
  },
  {
    id: "multiple",
    label: "ตัวอย่าง JSON สำหรับหลายตาราง",
    data: {
      groups: [
        {
          id: "east",
          nameTh: "โซนตะวันออก",
          nameEn: "East",
          rows: [exampleTeam],
        },
        {
          id: "west",
          nameTh: "โซนตะวันตก",
          nameEn: "West",
          rows: [
            {
              ...exampleTeam,
              nameTh: "สโมสรตัวอย่าง บี",
              nameEn: "Example Club B",
              abbreviation: "EXB",
            },
          ],
        },
      ],
    },
  },
];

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
  const [confirming, setConfirming] = useState<string | null>(null);
  const [result, setResult] = useState<
    { success: true } | { success: false; message: LocalizedText } | null
  >(null);
  const [draft, setDraft] = useState<{ revision: string | null } | null>(null);
  const [snapshot, setSnapshot] = useState("");
  const dirty = draft !== null || pending;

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

  function save() {
    if (!confirming || pending) return;
    const revision = draft === null ? season.snapshotRevision : draft.revision;
    startTransition(async () => {
      try {
        const response = await importStandingsAction(
          competition.slug,
          season.slug,
          revision,
          confirming,
        );
        if (response.ok) {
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
      {season.tableCount > 0 ? (
        <dl className={styles.metadata}>
          <div>
            <dt>{t("จำนวนตาราง")}</dt>
            <dd>{season.tableCount}</dd>
          </div>
          <div>
            <dt>{t("จำนวนทีมรวมทุกตาราง")}</dt>
            <dd>{season.rowCount}</dd>
          </div>
        </dl>
      ) : (
        <p className={admin.hint}>{t("ยังไม่มีข้อมูลตารางคะแนน")}</p>
      )}
      <form
        className={styles.form}
        aria-busy={pending}
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending && snapshot.trim()) setConfirming(snapshot);
        }}
      >
        <fieldset className={styles.fields} disabled={pending}>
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
              onChange={(event) => {
                if (!draft) setDraft({ revision: season.snapshotRevision });
                if (result) setResult(null);
                setSnapshot(event.target.value);
              }}
              aria-describedby="standings-json-hint"
              autoCapitalize="off"
              spellCheck={false}
              required
            />
            <span id="standings-json-hint" className={admin.hint}>
              {t(
                "ใช้ rows สำหรับตารางเดียว หรือ groups สำหรับหลายตาราง โดยเรียงทีมตามอันดับในแต่ละตาราง",
              )}
            </span>
          </div>
        </fieldset>
        <Accordion>
          {examples.map(({ id, label, data }) => (
            <AccordionItem key={id} value={id}>
              <AccordionTrigger>{t(label)}</AccordionTrigger>
              <AccordionContent>
                <pre className={styles.example} data-localize="off">
                  {JSON.stringify(data, null, 2)}
                </pre>
              </AccordionContent>
            </AccordionItem>
          ))}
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
            <AlertDialogTitle>
              {t("ยืนยันการแทนที่ตารางคะแนน")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              <strong data-localize="off">
                {competition.name[language]} · {season.label}
              </strong>
              <br />
              {t(
                "ข้อมูลที่ผ่านการตรวจสอบจะแทนที่ตารางทั้งหมดของรายการและฤดูกาลที่เลือก",
              )}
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
              แทนที่ตารางทั้งหมด
            </AdminActionButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
