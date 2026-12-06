"use client";

import { useEffect, useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { Switch } from "@/components/ui/switch";
import {
  defaultProviders,
  liveProviders,
  orderedProviders,
  providerNames,
  type LiveProvider,
} from "@/lib/live-scores/sources";
import { AdminActionButton } from "../admin-action-button";
import admin from "../admin.module.css";
import { saveLiveScoreSettings } from "./actions";
import styles from "./form.module.css";

const feedback = {
  saved: "บันทึกแหล่งสกอร์สดแล้ว",
  invalid: "ตรวจสอบแหล่งที่เลือกและการยืนยันสิทธิ์ แล้วลองบันทึกอีกครั้ง",
  conflict:
    "มีผู้แก้ไขการตั้งค่านี้แล้ว โหลดหน้าใหม่เพื่อตรวจสอบค่าล่าสุดก่อนบันทึก",
  failed: "บันทึกแหล่งสกอร์สดไม่สำเร็จ กรุณาลองอีกครั้ง",
};

export function LiveScoreSettingsForm({
  initial,
}: {
  initial: { enabled: LiveProvider[]; revision: number };
}) {
  const { language, translate: t } = useLanguage();
  const { setNavigationBlocked } = useNavigationBlocker();
  const [saved, setSaved] = useState(initial);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [result, setResult] = useState<keyof typeof feedback>();
  const [pending, startTransition] = useTransition();
  const dirty = liveProviders.some(
    (source) => enabled.includes(source) !== saved.enabled.includes(source),
  );
  const needsRights = enabled.some(
    (source) =>
      !defaultProviders.includes(source) && !saved.enabled.includes(source),
  );
  const canSave = dirty && !pending && (!needsRights || rightsConfirmed);

  useEffect(() => {
    if (!dirty && !pending) return;
    setNavigationBlocked(true);
    const preventUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", preventUnload);
    return () => {
      setNavigationBlocked(false);
      window.removeEventListener("beforeunload", preventUnload);
    };
  }, [dirty, pending, setNavigationBlocked]);

  function save() {
    if (!canSave) return;
    setResult(undefined);
    startTransition(async () => {
      try {
        const response = await saveLiveScoreSettings(
          enabled,
          saved.revision,
          rightsConfirmed,
        );
        if (response.error || response.revision === undefined) {
          setResult(response.error ?? "failed");
          return;
        }
        setSaved({ enabled, revision: response.revision });
        setRightsConfirmed(false);
        setResult("saved");
      } catch {
        setResult("failed");
      }
    });
  }

  function sourceRow(source: LiveProvider) {
    const checked = enabled.includes(source);
    return (
      <label key={source} className={styles.row}>
        <span>{providerNames[source]}</span>
        <span className={admin.hint} aria-hidden="true">
          {language === "th"
            ? checked
              ? "เปิด"
              : "ปิด"
            : checked
              ? "On"
              : "Off"}
        </span>
        <Switch
          aria-label={providerNames[source]}
          aria-describedby={
            defaultProviders.includes(source) ? undefined : "source-rights"
          }
          checked={checked}
          disabled={pending}
          onCheckedChange={(value) => {
            setEnabled(
              value
                ? orderedProviders([...enabled, source])
                : enabled.filter((id) => id !== source),
            );
            if (!defaultProviders.includes(source)) setRightsConfirmed(false);
            setResult(undefined);
          }}
        />
      </label>
    );
  }

  return (
    <form
      className={`${admin.panel} ${styles.settings}`}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {liveProviders
        .filter((source) => defaultProviders.includes(source))
        .map(sourceRow)}
      <section className={styles.additional}>
        <h2>{t("แหล่งข้อมูลเพิ่มเติม")}</h2>
        <p id="source-rights" className={admin.hint}>
          {t(
            "แหล่งเหล่านี้ปิดไว้โดยค่าเริ่มต้น เปิดใช้ได้เมื่อเว็บไซต์มีสิทธิ์นำข้อมูลมาแสดง",
          )}
        </p>
        {liveProviders
          .filter((source) => !defaultProviders.includes(source))
          .map(sourceRow)}
      </section>
      {needsRights && (
        <label className={styles.confirm}>
          <input
            type="checkbox"
            required
            disabled={pending}
            checked={rightsConfirmed}
            onChange={(event) => setRightsConfirmed(event.target.checked)}
          />
          {t("ยืนยันว่าเว็บไซต์มีสิทธิ์แสดงข้อมูลจากทุกแหล่งที่เปิดเพิ่ม")}
        </label>
      )}
      {!enabled.length && (
        <p role="status" className={admin.hint}>
          {t(
            "เมื่อปิดทุกแหล่ง หน้าโปรแกรมจะแสดงเฉพาะเวลาแข่งและผลที่เผยแพร่แล้ว",
          )}
        </p>
      )}
      <div className={admin.actions}>
        <AdminActionButton
          disabled={!canSave}
          pending={pending}
          pendingLabel="กำลังบันทึกแหล่งสกอร์สด…"
        >
          บันทึกการเปลี่ยนแปลง
        </AdminActionButton>
        {result && (
          <p
            role={result === "saved" ? "status" : "alert"}
            className={result === "saved" ? admin.success : admin.error}
          >
            {t(feedback[result])}
          </p>
        )}
      </div>
    </form>
  );
}
