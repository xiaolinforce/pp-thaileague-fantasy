"use client";

import {
  CircleCheck,
  Languages,
  LoaderCircle,
  Settings as SettingsIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { updateInterfaceLanguageAction } from "@/app/fantasy-actions";
import { AppShell } from "@/components/fantasy/app-shell";
import { PageHero } from "@/components/fantasy/document-page";
import { useAppIdentity } from "@/components/fantasy/identity";
import {
  LanguageSwitcher,
  useLanguage,
  type Language,
} from "@/components/fantasy/i18n";
import { toast } from "@/components/ui/sonner";

export default function SettingsPage() {
  const router = useRouter();
  const identity = useAppIdentity();
  const { language, setLanguage } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  const changeLanguage = async (nextLanguage: Language) => {
    const previousLanguage = language;
    setLanguage(nextLanguage);
    setStatus("");
    if (identity?.isGuest) {
      setStatus("บันทึกภาษาบนอุปกรณ์เครื่องนี้แล้ว");
      return;
    }

    setSaving(true);
    try {
      const result = await updateInterfaceLanguageAction({
        language: nextLanguage,
      });
      if (!result.ok) {
        setLanguage(previousLanguage);
        toast.error(result.message);
        return;
      }
      setStatus(result.message);
      router.refresh();
    } catch {
      setLanguage(previousLanguage);
      toast.error(
        previousLanguage === "th"
          ? "บันทึกภาษาไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"
          : "Could not save the language. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <main id="main-content" className="content product-content account-page">
        <PageHero
          icon={<SettingsIcon />}
          title="ตั้งค่า"
          description={
            language === "th"
              ? "ปรับการแสดงผลของเกมให้เหมาะกับคุณ"
              : "Choose how the game is shown to you."
          }
        />

        <section
          className="product-card account-task-card"
          aria-labelledby="language-heading"
        >
          <div className="profile-section-heading">
            <span className="settings-icon orange" aria-hidden="true">
              <Languages />
            </span>
            <div>
              <h2 id="language-heading">ภาษา</h2>
              <p id="language-description">
                {language === "th"
                  ? "ใช้กับเมนู ปุ่ม และข้อความในเกม"
                  : "Used for menus, buttons, and game text."}
              </p>
            </div>
          </div>

          <div className="language-preference-panel">
            <LanguageSwitcher
              disabled={saving}
              describedBy="language-description"
              onValueChange={changeLanguage}
            />
          </div>

          <div className="settings-save-status" aria-live="polite">
            {saving ? (
              <>
                <LoaderCircle className="spin" size={16} aria-hidden="true" />
                <span>กำลังบันทึกภาษา…</span>
              </>
            ) : status ? (
              <>
                <CircleCheck size={16} aria-hidden="true" />
                <span>{status}</span>
              </>
            ) : null}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
