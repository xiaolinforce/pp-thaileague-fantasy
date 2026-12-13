"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FileUp } from "lucide-react";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminFieldLabels, statusLabels } from "@/lib/admin-copy";
import {
  THAI_FOOTBALL_IMPORT_MAX_BYTES,
  THAI_FOOTBALL_IMPORT_MAX_ROWS,
  type ImportPreviewRow,
} from "@/lib/thai-football-import";
import { AdminActionButton } from "../../admin-action-button";
import admin from "../../admin.module.css";
import { AdminNotice } from "../../components";
import { applyThaiFootballImport, previewThaiFootballImport } from "./actions";
import styles from "./import.module.css";

const exampleJson = JSON.stringify(
  [
    {
      sourceKey: "example:2027-001",
      matchDate: "2027-01-15",
      kickoffTime: "18:00",
      status: "scheduled",
      competition: "รายการตัวอย่าง",
      competitionEn: "Example Cup",
      home: {
        name: "สโมสรตัวอย่าง เอ",
        nameEn: "Example Club A",
        kind: "club",
        countryCode: "th",
      },
      away: {
        name: "สโมสรตัวอย่าง บี",
        nameEn: "Example Club B",
        kind: "club",
        countryCode: "th",
      },
    },
  ],
  null,
  2,
);

const categories = [
  { key: "new", label: "รายการใหม่" },
  { key: "update", label: "รายการแก้ไข" },
  { key: "duplicate", label: "รายการซ้ำ" },
  { key: "issue", label: "ต้องตรวจสอบ" },
] as const;

type Preview = { token: string | null; rows: ImportPreviewRow[] };
type ImportCounts = { created: number; updated: number; duplicates: number };
const pageSize = 25;
const maximumKilobytes = THAI_FOOTBALL_IMPORT_MAX_BYTES / 1024;
const matchFieldLabels: Record<string, string> = {
  ...adminFieldLabels,
  homeExternalTeamId: "ทีมเหย้าจากรายชื่อทีม",
  awayExternalTeamId: "ทีมเยือนจากรายชื่อทีม",
};

function JsonExample() {
  const { translate: t } = useLanguage();
  const [feedback, setFeedback] = useState("");

  async function copyExample() {
    try {
      await navigator.clipboard.writeText(exampleJson);
      setFeedback("คัดลอกตัวอย่างแล้ว");
    } catch {
      setFeedback("เลือกข้อความตัวอย่างเพื่อคัดลอก");
    }
  }

  return (
    <Accordion>
      <AccordionItem>
        <AccordionTrigger>{t("ดู JSON ตัวอย่าง")}</AccordionTrigger>
        <AccordionContent>
          <div className={styles.example}>
            <p className={admin.hint}>
              {t("รายการแมตช์ใน JSON ใช้วันที่ YYYY-MM-DD และเวลาไทย HH:mm")}
            </p>
            <p className={admin.hint}>
              {t("ผลการแข่งขันใช้ status: finished และระบุสกอร์ทั้งสองทีม")}
            </p>
            <p className={admin.hint}>
              {t(
                "ใช้ sourceKey จากแหล่งข้อมูลเดิมเพื่ออัปเดตแมตช์ หรือใช้ matchId เพื่อระบุแมตช์ที่มีอยู่",
              )}
            </p>
            <p className={admin.hint}>
              {t(
                "ใช้ externalTeamId ใน home หรือ away เพื่อเลือกทีมที่บันทึกไว้จากหน้าแก้ไขแมตช์",
              )}
            </p>
            <p className={admin.hint}>
              {t(
                "การแก้ไขจะคงค่าในช่องที่ไม่ส่งมา ใช้ null เพื่อล้างช่องที่เป็นตัวเลือก",
              )}
            </p>
            <pre className={styles.code} data-localize="off">
              {exampleJson}
            </pre>
            <div className={styles.actions}>
              <Button type="button" variant="outline" onClick={copyExample}>
                {t("คัดลอกตัวอย่าง")}
              </Button>
              <span className={admin.hint} role="status">
                {feedback ? t(feedback) : ""}
              </span>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

function PreviewRow({ row }: { row: ImportPreviewRow }) {
  const { translate: t } = useLanguage();
  const details = row.newDetails;

  function changeValue(field: string, value: string | null) {
    if (value === null) return "—";
    if (field === "status") return t(statusLabels[value] ?? value);
    if (field === "homeKind" || field === "awayKind") {
      return t(value === "national" ? "ทีมชาติ" : "สโมสร");
    }
    return value;
  }

  return (
    <li className={styles.row}>
      <div className={styles.rowHeading}>
        <span className={styles.meta}>
          {t("รายการ")} {row.line}
        </span>
        {row.matchDate ? (
          <time
            className={styles.meta}
            dateTime={row.matchDate}
            data-localize="off"
          >
            {row.matchDate}
          </time>
        ) : null}
        {row.description ? (
          <strong data-localize="off">{row.description}</strong>
        ) : null}
      </div>
      {details ? (
        <p className={styles.meta}>
          {t(statusLabels[details.status])} ·{" "}
          {details.kickoffTime ?? t("ยังไม่ระบุเวลา")}
          {details.score && ` · ${t("สกอร์")} ${details.score}`}
          {details.shootout && ` · ${t("ดวลจุดโทษ")} ${details.shootout}`}
        </p>
      ) : null}
      {row.error ? (
        <div className={styles.issue}>
          <p>{t(row.error)}</p>
          {row.field ? (
            <p>
              {t("ช่องข้อมูล")} <code data-localize="off">{row.field}</code>
            </p>
          ) : null}
        </div>
      ) : null}
      {row.candidates?.length ? (
        <div className={styles.candidates}>
          <p className={admin.hint}>
            {t(
              "กรุณาใส่ matchId ที่ตรงกับแมตช์ หรือแก้ข้อมูลที่ทำให้จับคู่ผิด",
            )}
          </p>
          <ul aria-label={t("เลือกแมตช์ที่ตรงกัน")}>
            {row.candidates.map((candidate) => (
              <li key={candidate.id}>
                <span data-localize="off">{candidate.description}</span>
                <code data-localize="off">{"matchId: " + candidate.id}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {row.changes?.length ? (
        <div
          className={admin.scroll}
          role="region"
          tabIndex={0}
          aria-label={t("รายการแก้ไข") + " " + row.line}
        >
          <table className={admin.table + " " + styles.changes}>
            <thead>
              <tr>
                <th scope="col">{t("ช่องข้อมูล")}</th>
                <th scope="col">{t("ค่าเดิม")}</th>
                <th scope="col">{t("ค่าใหม่")}</th>
              </tr>
            </thead>
            <tbody>
              {row.changes.map(({ field, before, after }) => (
                <tr key={field}>
                  <th scope="row">{t(matchFieldLabels[field] ?? field)}</th>
                  <td data-localize="off">{changeValue(field, before)}</td>
                  <td data-localize="off">{changeValue(field, after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </li>
  );
}

function PreviewRows({ rows }: { rows: ImportPreviewRow[] }) {
  const { translate: t } = useLanguage();
  const [shown, setShown] = useState(pageSize);
  if (!rows.length)
    return <p className={admin.hint}>{t("ไม่พบรายการในกลุ่มนี้")}</p>;

  return (
    <>
      <ol className={styles.rows}>
        {rows.slice(0, shown).map((row) => (
          <PreviewRow key={row.line} row={row} />
        ))}
      </ol>
      {shown < rows.length ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setShown((previous) => previous + pageSize)}
        >
          {t("เพิ่มรายการอื่นในกลุ่ม")}
        </Button>
      ) : null}
    </>
  );
}

function Counts({ counts }: { counts: ImportCounts }) {
  const { language, translate: t } = useLanguage();
  const format = new Intl.NumberFormat(language);
  return (
    <span className={styles.counts}>
      <span>
        {t("เพิ่มใหม่")} {format.format(counts.created)} {t("แมตช์")}
      </span>
      <span>
        {t("แก้ไขแล้ว")} {format.format(counts.updated)} {t("แมตช์")}
      </span>
      <span>
        {t("ข้ามรายการซ้ำ")} {format.format(counts.duplicates)} {t("แมตช์")}
      </span>
    </span>
  );
}

export function ThaiFootballImport() {
  const { translate: t } = useLanguage();
  const { setNavigationBlocked } = useNavigationBlocker();
  const [json, setJson] = useState("");
  const [fileName, setFileName] = useState("");
  const [readingFile, setReadingFile] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [outcome, setOutcome] = useState<ImportCounts | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewPending, startPreview] = useTransition();
  const [applyPending, startApply] = useTransition();
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const busy = previewPending || applyPending || readingFile;
  const dirty = busy || json.trim() !== "";
  const grouped = Map.groupBy(preview?.rows ?? [], (row) => row.kind);
  const counts = {
    created: grouped.get("new")?.length ?? 0,
    updated: grouped.get("update")?.length ?? 0,
    duplicates: grouped.get("duplicate")?.length ?? 0,
  };
  const issues = grouped.get("issue")?.length ?? 0;
  const changes = counts.created + counts.updated;
  const initialTab = issues
    ? "issue"
    : counts.created
      ? "new"
      : counts.updated
        ? "update"
        : "duplicate";

  useEffect(() => {
    setNavigationBlocked(dirty);
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => {
      setNavigationBlocked(false);
      window.removeEventListener("beforeunload", handler);
    };
  }, [dirty, setNavigationBlocked]);

  useEffect(() => {
    if (preview && !previewPending) reviewHeading.current?.focus();
  }, [preview, previewPending]);

  function resetReview() {
    setError("");
    setPreview(null);
    setOutcome(null);
  }

  async function loadFile(file: File) {
    resetReview();
    if (!file.name.toLowerCase().endsWith(".json")) {
      setError("กรุณาเลือกไฟล์นามสกุล .json");
      return;
    }
    if (file.size > THAI_FOOTBALL_IMPORT_MAX_BYTES) {
      setError("ไฟล์ JSON ต้องมีขนาดไม่เกิน 500 KB");
      return;
    }

    setReadingFile(true);
    try {
      const decoder = new TextDecoder("utf-8", { fatal: true });
      setJson(decoder.decode(await file.arrayBuffer()));
      setFileName(file.name);
    } catch {
      setError("อ่านไฟล์ไม่สำเร็จ");
    } finally {
      setReadingFile(false);
    }
  }

  function review() {
    if (busy || !json.trim()) return;
    resetReview();
    if (
      new TextEncoder().encode(json).byteLength > THAI_FOOTBALL_IMPORT_MAX_BYTES
    ) {
      setError("ไฟล์ JSON ต้องมีขนาดไม่เกิน 500 KB");
      return;
    }
    startPreview(async () => {
      try {
        const result = await previewThaiFootballImport(json);
        if (result.ok) setPreview(result.preview);
        else setError(result.error);
      } catch {
        setError("ตรวจรายการไม่สำเร็จ");
      }
    });
  }

  function apply() {
    const token = preview?.token;
    if (busy || !token || !changes || issues) return;
    startApply(async () => {
      try {
        const result = await applyThaiFootballImport(json, token);
        if (result.ok) {
          setJson("");
          setFileName("");
          setOutcome({
            created: result.created,
            updated: result.updated,
            duplicates: result.duplicates,
          });
        } else {
          setError(result.error);
        }
      } catch {
        setError("นำเข้าไม่สำเร็จ กรุณาตรวจรายการอีกครั้ง");
      } finally {
        setConfirmOpen(false);
        setPreview(null);
      }
    });
  }

  return (
    <>
      <section className={admin.panel} aria-labelledby="import-matches-data">
        <h2 id="import-matches-data">{t("ข้อมูลแมตช์")}</h2>
        <form
          className={styles.source}
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
        >
          <fieldset className={styles.source} disabled={busy}>
            <div className={styles.field}>
              <span>{t("ไฟล์ JSON")}</span>
              <div className={styles.filePicker}>
                <Input
                  id="import-matches-file"
                  className={styles.fileInput}
                  type="file"
                  accept=".json,application/json"
                  aria-describedby="import-matches-file-status import-matches-limit"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void loadFile(file);
                  }}
                />
                <label
                  htmlFor="import-matches-file"
                  className={`secondary-button ${styles.fileButton}`}
                >
                  <FileUp aria-hidden="true" width={16} height={16} />
                  {t("เลือกไฟล์ JSON")}
                </label>
                <span
                  id="import-matches-file-status"
                  className={styles.fileName}
                  role="status"
                  data-localize="off"
                >
                  {readingFile
                    ? t("กำลังอ่านไฟล์…")
                    : fileName || t("ยังไม่ได้เลือกไฟล์ หรือวาง JSON ด้านล่าง")}
                </span>
              </div>
            </div>
            <label className={styles.field}>
              {t("วางหรือแก้ไข JSON")}
              <textarea
                className={styles.json}
                name="json"
                rows={12}
                dir="ltr"
                spellCheck={false}
                data-localize="off"
                aria-describedby="import-matches-limit"
                value={json}
                onChange={(event) => {
                  setJson(event.target.value);
                  setFileName("");
                  resetReview();
                }}
              />
            </label>
            <p className={admin.hint} id="import-matches-limit">
              {t("สูงสุด")} {THAI_FOOTBALL_IMPORT_MAX_ROWS} {t("แมตช์ต่อชุด")} ·{" "}
              {maximumKilobytes} KB
            </p>
          </fieldset>

          <JsonExample />

          {error ? <AdminNotice tone="danger" title={t(error)} /> : null}
          {outcome ? (
            <div role="status">
              <AdminNotice tone="success" title={t("นำเข้าแมตช์สำเร็จ")}>
                <Counts counts={outcome} />
              </AdminNotice>
            </div>
          ) : null}
          <div className={styles.actions}>
            <AdminActionButton
              pending={previewPending}
              pendingLabel="กำลังตรวจรายการ…"
              disabled={busy || !json.trim()}
            >
              ตรวจรายการ
            </AdminActionButton>
          </div>
        </form>
      </section>

      {preview ? (
        <section
          className={admin.panel + " " + styles.review}
          aria-labelledby="import-matches-review"
        >
          <h2 id="import-matches-review" tabIndex={-1} ref={reviewHeading}>
            {t("ผลการตรวจรายการ")}
          </h2>
          {issues ? (
            <AdminNotice tone="warning" title={t("ต้องตรวจสอบ")}>
              {t("แก้รายการที่ต้องตรวจสอบใน JSON แล้วกดตรวจรายการอีกครั้ง")}
            </AdminNotice>
          ) : changes === 0 ? (
            <AdminNotice title={t("ทุกรายการตรงกับข้อมูลที่บันทึกไว้แล้ว")} />
          ) : null}
          <Tabs defaultValue={initialTab}>
            <TabsList className={styles.tabs} aria-label={t("ผลการตรวจรายการ")}>
              {categories.map(({ key, label }) => (
                <TabsTrigger key={key} value={key} className={styles.tab}>
                  {t(label)} {"(" + (grouped.get(key)?.length ?? 0) + ")"}
                </TabsTrigger>
              ))}
            </TabsList>
            {categories.map(({ key }) => (
              <TabsContent key={key} value={key} className={styles.reviewGroup}>
                <PreviewRows rows={grouped.get(key) ?? []} />
              </TabsContent>
            ))}
          </Tabs>
          {preview.token && changes > 0 && !issues ? (
            <div className={styles.actions}>
              <AlertDialog
                open={confirmOpen}
                onOpenChange={(open) => {
                  if (!applyPending) setConfirmOpen(open);
                }}
              >
                <AlertDialogTrigger
                  render={<Button type="button" className="primary-button" />}
                >
                  {t("ยืนยันนำเข้า")}
                </AlertDialogTrigger>
                <AlertDialogContent className="product-dialog">
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {t("ยืนยันการบันทึกแมตช์")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      <Counts counts={counts} />
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={applyPending}>
                      {t("ยกเลิก")}
                    </AlertDialogCancel>
                    <AdminActionButton
                      type="button"
                      pending={applyPending}
                      pendingLabel="กำลังนำเข้า…"
                      onClick={apply}
                    >
                      ยืนยันนำเข้า
                    </AdminActionButton>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              {counts.duplicates ? (
                <p className={admin.hint}>{t("รายการซ้ำจะข้ามเมื่อบันทึก")}</p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
