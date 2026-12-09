"use client";

import {
  BookOpen,
  ChevronRight,
  ExternalLink,
  History,
  LifeBuoy,
  Mail,
  MessageCircle,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { PublicLinks } from "./public-links";

import { AppShell } from "@/components/fantasy/app-shell";
import { PageHero } from "@/components/fantasy/document-page";
import { useLanguage } from "@/components/fantasy/i18n";

const facebookUrl = "https://www.facebook.com/ppfo0tball";
const supportEmail = "support@ppfootball.net";

export default function HelpPage({
  guestRecoveryHref,
}: {
  guestRecoveryHref?: string;
}) {
  const { language } = useLanguage();
  const th = language === "th";

  const guides = [
    {
      href: "/rules",
      icon: <BookOpen />,
      title: th ? "กติกาและวิธีเล่น" : "Rules and how to play",
      description: th
        ? "จัดทีม เปลี่ยนตัว ใช้ชิป และการคิดคะแนน"
        : "Squads, transfers, chips, and scoring",
    },
    {
      href: "/privacy",
      icon: <ShieldCheck />,
      title: th ? "นโยบายความเป็นส่วนตัว" : "Privacy Policy",
      description: th
        ? "ข้อมูลที่เราเก็บ และวิธีที่เราใช้ข้อมูล"
        : "What data we collect and how we use it",
    },
    {
      href: "/terms",
      icon: <ScrollText />,
      title: th ? "ข้อกำหนดการใช้งาน" : "Terms of Service",
      description: th
        ? "เงื่อนไขการเล่นและการใช้บริการ"
        : "The conditions for playing and using the service",
    },
  ];

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content reading-page">
        <PageHero
          icon={<LifeBuoy />}
          title={th ? "ช่วยเหลือ" : "Help"}
          description={
            th
              ? "มีคำถามเรื่องทีม บัญชี หรือกติกา ติดต่อทีมงาน PP Football ได้ตามช่องทางด้านล่าง"
              : "Questions about your team, account, or the rules? Reach the PP Football team below."
          }
        />

        <div className="help-page-body">
          {guestRecoveryHref && (
            <section
              className="product-card help-card help-card--recovery"
              aria-labelledby="help-recovery-heading"
            >
              <span className="help-card-icon" aria-hidden="true">
                <History />
              </span>
              <div className="help-card-copy">
                <h2 id="help-recovery-heading">
                  {th
                    ? "กลับเข้าทีม Guest จากเว็บเดิม"
                    : "Recover a Guest team from the old site"}
                </h2>
                <p>
                  {th
                    ? "เปิดลิงก์นี้ในเบราว์เซอร์ที่เคยเล่นบนเว็บเดิม ก่อนเข้าสู่ระบบหรือเริ่มเล่นแบบ Guest บนเว็บใหม่ หากเซสชันเดิมยังใช้งานได้ ระบบจะพาคุณเข้าทีมเดิมโดยอัตโนมัติ"
                    : "Use the browser you played in on the old site, before signing in or starting as a Guest on the new site. If your old session is still active, this link will sign you in to your existing team."}
                </p>
              </div>
              <a
                href={guestRecoveryHref}
                className="secondary-button"
                rel="nofollow noreferrer"
              >
                {th ? "กลับเข้าทีมเดิม" : "Open my old team"}
              </a>
            </section>
          )}

          <section aria-labelledby="help-contact-heading">
            <h2 className="help-section-title" id="help-contact-heading">
              {th ? "ติดต่อทีมงาน" : "Contact us"}
            </h2>
            <div className="help-contact-grid">
              <article className="product-card help-card help-card--facebook">
                <span className="help-card-icon" aria-hidden="true">
                  <MessageCircle />
                </span>
                <div className="help-card-copy">
                  <h3>Facebook</h3>
                  <p>
                    {th
                      ? "ส่งข้อความถึงทีมงานทางเพจ PP Football"
                      : "Send the team a message on the PP Football page."}
                  </p>
                </div>
                <a
                  href={facebookUrl}
                  className="primary-button"
                  target="_blank"
                  rel="noreferrer"
                >
                  {th ? "เปิดเพจ PP Football" : "Open PP Football"}
                  <ExternalLink size={16} aria-hidden="true" />
                  <span className="sr-only">
                    {th ? "(เปิดในแท็บใหม่)" : "(opens in a new tab)"}
                  </span>
                </a>
              </article>

              <article className="product-card help-card help-card--email">
                <span className="help-card-icon" aria-hidden="true">
                  <Mail />
                </span>
                <div className="help-card-copy">
                  <h3>{th ? "อีเมล" : "Email"}</h3>
                  <p>
                    {th
                      ? "ส่งรายละเอียดปัญหาหรือคำถามเกี่ยวกับบัญชีมาทางอีเมล"
                      : "Email us the details of a problem or an account question."}
                  </p>
                </div>
                <a href={`mailto:${supportEmail}`} className="secondary-button">
                  {supportEmail}
                </a>
              </article>
            </div>
          </section>

          <section aria-labelledby="help-guides-heading">
            <h2 className="help-section-title" id="help-guides-heading">
              {th ? "ข้อมูลที่ควรรู้" : "Useful guides"}
            </h2>
            <ul className="product-card help-guide-list">
              {guides.map((guide) => (
                <li key={guide.href}>
                  <Link href={guide.href}>
                    <span className="help-guide-icon" aria-hidden="true">
                      {guide.icon}
                    </span>
                    <span className="help-guide-copy">
                      <strong>{guide.title}</strong>
                      <span>{guide.description}</span>
                    </span>
                    <ChevronRight
                      className="help-guide-chevron"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <PublicLinks />
      </main>
    </AppShell>
  );
}
