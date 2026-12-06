"use client";

import Link from "next/link";
import { PublicLinks } from "./public-links";

import { AppShell } from "@/components/fantasy/app-shell";
import { useLanguage } from "@/components/fantasy/i18n";

const facebookUrl = "https://www.facebook.com/ppfo0tball";
const supportEmail = "support@ppfootball.net";

export default function HelpPage({
  guestRecoveryHref,
}: {
  guestRecoveryHref?: string;
}) {
  const { language } = useLanguage();

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content reading-page">
        <header className="reading-page-header">
          <h1>{language === "th" ? "ช่วยเหลือ" : "Help"}</h1>
        </header>

        <section
          className="help-support-column"
          aria-label={
            language === "th" ? "ช่องทางช่วยเหลือ" : "Support options"
          }
        >
          {guestRecoveryHref && (
            <section className="product-card help-support-card col-span-full">
              <h2>
                {language === "th"
                  ? "กลับเข้าทีม Guest จากเว็บเดิม"
                  : "Recover a Guest team from the old site"}
              </h2>
              <p className="mb-4">
                {language === "th"
                  ? "เปิดลิงก์นี้ในเบราว์เซอร์ที่เคยเล่นบนเว็บเดิม ก่อนเข้าสู่ระบบหรือเริ่มเล่นแบบ Guest บนเว็บใหม่ หากเซสชันเดิมยังใช้งานได้ ระบบจะพาคุณเข้าทีมเดิมโดยอัตโนมัติ"
                  : "Use the browser you played in on the old site, before signing in or starting as a Guest on the new site. If your old session is still active, this link will sign you in to your existing team."}
              </p>
              <a
                href={guestRecoveryHref}
                className="secondary-button max-w-fit"
                rel="nofollow noreferrer"
              >
                {language === "th" ? "กลับเข้าทีมเดิม" : "Open my old team"}
              </a>
            </section>
          )}

          <section className="product-card help-support-card help-support-card--facebook">
            <h2>
              {language === "th"
                ? "ติดต่อผ่าน Facebook"
                : "Contact us on Facebook"}
            </h2>
            <a
              href={facebookUrl}
              className="primary-button"
              target="_blank"
              rel="noreferrer"
            >
              {language === "th" ? "เปิดเพจ PP Football" : "Open PP Football"}
            </a>
          </section>

          <section className="product-card help-support-card">
            <h2>
              {language === "th" ? "ติดต่อทางอีเมล" : "Contact us by email"}
            </h2>
            <a href={`mailto:${supportEmail}`} className="secondary-button">
              {supportEmail}
            </a>
          </section>

          <section className="product-card help-support-card">
            <h2>
              {language === "th" ? "นโยบายและข้อกำหนด" : "Policies and terms"}
            </h2>
            <div className="help-legal-links">
              <Link href="/privacy" className="secondary-button">
                {language === "th" ? "ความเป็นส่วนตัว" : "Privacy"}
              </Link>
              <Link href="/terms" className="secondary-button">
                {language === "th" ? "ข้อกำหนด" : "Terms"}
              </Link>
            </div>
          </section>
        </section>
        <PublicLinks />
      </main>
    </AppShell>
  );
}
