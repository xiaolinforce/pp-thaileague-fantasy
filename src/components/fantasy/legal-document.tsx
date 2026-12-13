"use client";

import { CalendarDays, Mail, ScrollText, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PublicLinks } from "@/components/public/public-links";

import { AppShell } from "@/components/fantasy/app-shell";
import { DocumentToc, PageHero } from "@/components/fantasy/document-page";
import { useLanguage } from "@/components/fantasy/i18n";
import { SUPPORT_EMAIL } from "@/lib/support-contact";

export type LocalizedLegalText = {
  th: string;
  en: string;
};

export type LegalSection = {
  id: string;
  title: LocalizedLegalText;
  tocLabel?: LocalizedLegalText;
  paragraphs?: LocalizedLegalText[];
  bullets?: LocalizedLegalText[];
};

type LegalDocumentProps = {
  kind: "privacy" | "terms";
  title: LocalizedLegalText;
  summary: LocalizedLegalText;
  updatedAt: LocalizedLegalText;
  sections: LegalSection[];
};

export function LegalDocument({
  kind,
  title,
  summary,
  updatedAt,
  sections,
}: LegalDocumentProps) {
  const { language } = useLanguage();
  const localize = (value: LocalizedLegalText) => value[language];
  const Icon = kind === "privacy" ? ShieldCheck : ScrollText;

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content reading-page">
        <PageHero
          icon={<Icon />}
          title={localize(title)}
          description={localize(summary)}
        />

        <div className="legal-page-layout">
          <DocumentToc
            className="legal-toc"
            label={language === "th" ? "หัวข้อในเอกสาร" : "Document sections"}
            heading={language === "th" ? "หัวข้อในเอกสาร" : "Contents"}
            items={sections.map((section) => ({
              id: section.id,
              label: localize(section.tocLabel ?? section.title),
            }))}
          />

          <article className="product-card legal-document">
            <p className="legal-effective-date">
              <CalendarDays aria-hidden="true" />
              <span>
                {language === "th" ? "ปรับปรุงล่าสุด" : "Last updated"}:{" "}
                {localize(updatedAt)}
              </span>
            </p>

            {sections.map((section, index) => (
              <section
                className="legal-document-section"
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                key={section.id}
              >
                <h2 id={`${section.id}-heading`}>
                  <span className="legal-section-number" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>{localize(section.title)}</span>
                </h2>
                {section.paragraphs?.map((paragraph) => (
                  <p key={paragraph.th}>{localize(paragraph)}</p>
                ))}
                {section.bullets?.length ? (
                  <ul>
                    {section.bullets.map((bullet) => (
                      <li key={bullet.th}>{localize(bullet)}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}

            <footer className="legal-document-footer">
              <span className="legal-footer-icon" aria-hidden="true">
                <Mail />
              </span>
              <p>
                {language === "th"
                  ? "หากมีคำถามเกี่ยวกับเอกสารนี้ ติดต่อ"
                  : "For questions about this document, contact"}{" "}
                <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
              </p>
              <div>
                <Link href="/privacy">
                  {language === "th"
                    ? "นโยบายความเป็นส่วนตัว"
                    : "Privacy Policy"}
                </Link>
                <Link href="/terms">
                  {language === "th" ? "ข้อกำหนดการใช้งาน" : "Terms of Service"}
                </Link>
                <Link href="/help">
                  {language === "th" ? "ช่วยเหลือ" : "Help"}
                </Link>
              </div>
            </footer>
          </article>
        </div>
        <PublicLinks />
      </main>
    </AppShell>
  );
}
