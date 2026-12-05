"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { statusLabels } from "@/lib/admin-copy";
import { BANGKOK_TIME_ZONE } from "@/lib/thai-football-month";
import { AdminPendingIndicator } from "../admin-action-button";
import { AdminNotice, Status } from "../components";
import admin from "../admin.module.css";
import {
  previewFixtureScheduleAction,
  saveFixtureScheduleAction,
} from "./fixture-schedule-actions";
import styles from "./fixture-schedule.module.css";

type Draft = Parameters<typeof previewFixtureScheduleAction>[1];
type Preview = Extract<
  Awaited<ReturnType<typeof previewFixtureScheduleAction>>,
  { ok: true }
>["preview"];
type Message = { th: string; en: string };

const scheduleStatuses = ["scheduled", "postponed", "time_tbc"];
const inputDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: BANGKOK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const inputTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: BANGKOK_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function FixtureScheduleEditor({
  fixtureId,
  gameweek,
  kickoffAt,
  status,
  match,
}: {
  fixtureId: string;
  gameweek: number;
  kickoffAt: string | null;
  status: string;
  match: Message;
}) {
  const { language, translate } = useLanguage();
  const statusLabelId = useId();
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [problem, setProblem] = useState<Message | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const label = (th: string, en: string) => (language === "th" ? th : en);
  const kickoff = kickoffAt ? new Date(kickoffAt) : null;
  const draft = edits ?? {
    status,
    date: kickoff ? inputDate.format(kickoff) : "",
    time: kickoff ? inputTime.format(kickoff) : "",
    reason: "",
    sourceUrl: "",
  };
  const scheduled = draft.status === "scheduled";

  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);

  useEffect(() => {
    if (!open || (!edits && !pending)) return;
    const preserveEdits = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", preserveEdits);
    return () => window.removeEventListener("beforeunload", preserveEdits);
  }, [open, edits, pending]);

  function edit(changes: Partial<Draft>) {
    setEdits({ ...draft, ...changes });
    setProblem(null);
  }

  function submit() {
    if (inFlight.current) return;
    const values = scheduled ? draft : { ...draft, date: "", time: "" };
    inFlight.current = true;
    setProblem(null);
    startTransition(async () => {
      try {
        if (preview) {
          const result = await saveFixtureScheduleAction(
            fixtureId,
            values,
            preview.revision,
          );
          setPreview(null);
          if (result.ok) {
            setEdits(null);
            setOpen(false);
            setSaved(true);
          } else {
            setProblem(result.message);
          }
        } else {
          const result = await previewFixtureScheduleAction(fixtureId, values);
          if (result.ok) setPreview(result.preview);
          else setProblem(result.message);
        }
      } catch {
        setPreview(null);
        setProblem({
          th: "ตรวจสอบการเชื่อมต่อและสิทธิ์บัญชี แล้วกดตรวจรายการอีกครั้ง",
          en: "Check your connection and access, then review the change again.",
        });
      } finally {
        inFlight.current = false;
      }
    });
  }

  function timeValue(value: string | null) {
    if (!value) return label("ยังไม่กำหนด", "To be confirmed");
    const date = new Intl.DateTimeFormat(label("th-TH", "en-GB"), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: BANGKOK_TIME_ZONE,
    }).format(new Date(value));
    return <time dateTime={value}>{date}</time>;
  }

  const actionLabel = label("แก้วัน–เวลาแข่ง", "Edit kickoff");
  const pendingLabel = preview
    ? label("กำลังบันทึก…", "Saving…")
    : label("กำลังตรวจรายการ…", "Reviewing…");

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next, details) => {
          if (inFlight.current || pending) {
            details.cancel();
            return;
          }
          setOpen(next);
          setPreview(null);
          setProblem(null);
          if (next) {
            setSaved(false);
            const url = new URL(window.location.href);
            if (
              url.searchParams.get("fixture") !== fixtureId ||
              url.searchParams.get("gw") !== String(gameweek)
            ) {
              // Keep the active fixture selected if its new time changes the list order.
              url.searchParams.set("gw", String(gameweek));
              url.searchParams.set("fixture", fixtureId);
              window.history.replaceState(null, "", url);
            }
          }
        }}
      >
        <DialogTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10"
            />
          }
          data-localize="off"
        >
          {actionLabel}
        </DialogTrigger>
        <DialogContent
          className={`product-dialog ${styles.dialog}`}
          mobileLayout="center"
          closeLabel={label("ปิด", "Close")}
          showCloseButton={!pending}
          data-localize="off"
        >
          <DialogHeader>
            <DialogTitle>{actionLabel}</DialogTitle>
            <DialogDescription>
              {match[language]} · GW {gameweek}
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid min-w-0 gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            {preview ? (
              <div className="grid min-w-0 gap-3">
                <h3 ref={previewHeading} tabIndex={-1} className="font-medium">
                  {label("ตรวจรายการก่อนบันทึก", "Review change before saving")}
                </h3>
                <dl className="grid gap-2.5 wrap-anywhere">
                  {preview.before.kickoffAt !== preview.after.kickoffAt ? (
                    <div>
                      <dt className="text-muted-foreground">
                        {label(
                          "วัน–เวลาแข่ง (เวลาไทย)",
                          "Kickoff (Bangkok time)",
                        )}
                      </dt>
                      <dd>
                        {timeValue(preview.before.kickoffAt)}
                        {" → "}
                        {timeValue(preview.after.kickoffAt)}
                      </dd>
                    </div>
                  ) : null}
                  {preview.before.status !== preview.after.status ? (
                    <div>
                      <dt className="text-muted-foreground">
                        {label("สถานะการแข่งขัน", "Match status")}
                      </dt>
                      <dd className="mt-1 flex flex-wrap items-center gap-2">
                        <Status value={preview.before.status} />
                        <span>→</span>
                        <Status value={preview.after.status} />
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-muted-foreground">
                      {label(
                        "Deadline จัดทีม (เวลาไทย)",
                        "Gameweek deadline (Bangkok time)",
                      )}
                    </dt>
                    <dd>
                      {timeValue(preview.before.deadlineAt)}
                      {preview.deadlineEffect === "changed" ? (
                        <>
                          {" "}
                          {"→ "}
                          {timeValue(preview.after.deadlineAt)}
                        </>
                      ) : (
                        label(" (คงเดิม)", " (unchanged)")
                      )}
                    </dd>
                    {preview.deadlineEffect === "preserved" ? (
                      <dd className="text-muted-foreground">
                        {label(
                          "Gameweek นี้ปิดรับจัดทีมแล้ว",
                          "Squad selection has closed for this Gameweek.",
                        )}
                      </dd>
                    ) : null}
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {label(
                        "เหตุผลที่บันทึกในประวัติ",
                        "Reason recorded in the audit log",
                      )}
                    </dt>
                    <dd>{draft.reason.trim()}</dd>
                  </div>
                  {draft.sourceUrl.trim() ? (
                    <div>
                      <dt className="text-muted-foreground">
                        {label(
                          "ลิงก์ประกาศที่บันทึกในประวัติ",
                          "Announcement URL recorded in the audit log",
                        )}
                      </dt>
                      <dd>{draft.sourceUrl.trim()}</dd>
                    </div>
                  ) : null}
                </dl>
                {preview.hasReminderCampaign &&
                preview.deadlineEffect === "changed" ? (
                  <AdminNotice tone="warning">
                    {label(
                      "การส่งอีเมลเตือนรอบถัดไปจะถูกระงับ เพราะแคมเปญยังใช้ Deadline เดิม",
                      "Further reminder batches will be blocked because the campaign uses the old deadline.",
                    )}
                  </AdminNotice>
                ) : null}
              </div>
            ) : (
              <fieldset disabled={pending} className="grid min-w-0 gap-3">
                <div className="grid gap-1.5">
                  <span id={statusLabelId} className="font-medium">
                    {label("สถานะการแข่งขัน", "Match status")}
                  </span>
                  <Select
                    value={draft.status}
                    disabled={pending}
                    onValueChange={(value) => value && edit({ status: value })}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-labelledby={statusLabelId}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      {scheduleStatuses.map((value) => (
                        <SelectItem key={value} value={value}>
                          {translate(statusLabels[value])}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {scheduled ? (
                  <div className="grid gap-3 tablet:grid-cols-2">
                    <label className="grid min-w-0 gap-1.5 font-medium">
                      {label("วันแข่ง (เวลาไทย)", "Match date (Bangkok time)")}
                      <Input
                        type="date"
                        value={draft.date}
                        onChange={(event) => edit({ date: event.target.value })}
                        required
                      />
                    </label>
                    <label className="grid min-w-0 gap-1.5 font-medium">
                      {label(
                        "เวลาแข่ง (เวลาไทย)",
                        "Kickoff time (Bangkok time)",
                      )}
                      <Input
                        type="time"
                        value={draft.time}
                        onChange={(event) => edit({ time: event.target.value })}
                        required
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    {label(
                      "ซ่อนวันและเวลาแข่งเดิมจากหน้าโปรแกรมจนกว่าจะยืนยันกำหนดการใหม่",
                      "The previous kickoff will be removed from the fixtures page until a new time is confirmed.",
                    )}
                  </p>
                )}
                <label className="grid gap-1.5 font-medium">
                  {label("เหตุผล", "Reason")}
                  <Input
                    value={draft.reason}
                    maxLength={500}
                    onChange={(event) => edit({ reason: event.target.value })}
                    required
                  />
                </label>
                <label className="grid gap-1.5 font-medium">
                  {label("ลิงก์ประกาศ (ถ้ามี)", "Announcement URL (optional)")}
                  <Input
                    type="url"
                    value={draft.sourceUrl}
                    maxLength={2048}
                    onChange={(event) =>
                      edit({ sourceUrl: event.target.value })
                    }
                  />
                </label>
              </fieldset>
            )}
            {problem ? (
              <AdminNotice tone="danger">{problem[language]}</AdminNotice>
            ) : null}
            <DialogFooter className="modal-actions">
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  if (preview) setPreview(null);
                  else setOpen(false);
                }}
              >
                {preview
                  ? label("กลับไปแก้ไข", "Back to edit")
                  : label("ยกเลิก", "Cancel")}
              </Button>
              <Button type="submit" disabled={pending} aria-busy={pending}>
                {pending ? <AdminPendingIndicator /> : null}
                {pending
                  ? pendingLabel
                  : preview
                    ? label("ยืนยันและบันทึก", "Confirm and save")
                    : label("ตรวจรายการ", "Review change")}
              </Button>
              <span className="sr-only" role="status">
                {pending ? pendingLabel : ""}
              </span>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <span
        className={saved ? admin.success : "sr-only"}
        role="status"
        data-localize="off"
      >
        {saved
          ? label("บันทึกโปรแกรมแข่งแล้ว", "Fixture schedule saved.")
          : null}
      </span>
    </>
  );
}
