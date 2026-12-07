import type { Metadata } from "next";

export const SITE_URL = "https://ppthaileague.com";
export const SITE_NAME = "PP Thai League Fantasy";
export const PUBLIC_PATHS = [
  "/",
  "/home",
  "/rules",
  "/fixtures",
  "/standings",
  "/thai-football",
  "/news",
  "/help",
  "/privacy",
  "/terms",
] as const;
export type PublicPath = (typeof PUBLIC_PATHS)[number];
export const isPreview = process.env.VERCEL_ENV === "preview";

const copy: Record<PublicPath, { th: [string, string]; en: [string, string] }> =
  {
    "/": {
      th: [
        "แฟนตาซีไทยลีก 2026/27",
        "เล่นแฟนตาซีฟุตบอลไทยลีก เลือกนักเตะ 15 คน จัดตัวจริงและกัปตัน ลุ้นคะแนนจากผลงานจริง แล้วสร้างลีกแข่งกับเพื่อน เริ่มทดลองเล่นแบบ Guest ได้",
      ],
      en: [
        "Thai League Fantasy 2026/27",
        "Build a 15-player Thai League fantasy squad, choose your captain and compete with friends using points from real matches. Try playing as a guest.",
      ],
    },
    "/home": {
      th: [
        "หน้าแรกไทยลีก: โปรแกรม ตารางคะแนน และข่าวล่าสุด",
        "สรุปไทยลีกในหน้าเดียว ดูโปรแกรมแข่งสัปดาห์นี้ หัวตารางคะแนน ข่าวล่าสุด และเวลาปิดรับจัดทีมแฟนตาซี",
      ],
      en: [
        "Thai League home: fixtures, table and latest news",
        "Thai League at a glance: this week's fixtures, the top of the table, the latest news and the Fantasy deadline.",
      ],
    },
    "/rules": {
      th: [
        "กติกาและวิธีเล่นแฟนตาซีไทยลีก",
        "เริ่มเล่น PP Thai League Fantasy พร้อมกติกาเลือกทีม โควตานักเตะ Level การย้ายทีม ชิป กัปตัน ตัวสำรอง และการคิดคะแนน",
      ],
      en: [
        "Thai League Fantasy rules and how to play",
        "Get started with PP Thai League Fantasy and read the squad limits, player tiers, transfers, chips, captaincy, substitutions and scoring rules.",
      ],
    },
    "/fixtures": {
      th: [
        "โปรแกรมและผลการแข่งขันไทยลีก 2026/27",
        "ดูโปรแกรมและผลการแข่งขันไทยลีก 1 ฤดูกาล 2026/27 แยกตามสัปดาห์ พร้อมเวลาประเทศไทย เพื่อวางแผนทีมแฟนตาซีของคุณ",
      ],
      en: [
        "Thai League 1 fixtures and results 2026/27",
        "Browse Thai League 1 fixtures and results for 2026/27 by matchweek, with kickoff times in Thailand, to plan your fantasy squad.",
      ],
    },
    "/standings": {
      th: [
        "ตารางคะแนนฟุตบอลไทย",
        "ดูอันดับและคะแนนของทีมในรายการฟุตบอลไทยและรายการที่สโมสรไทยลงแข่งขัน",
      ],
      en: [
        "Thai football standings",
        "Browse team rankings and points for Thai football and competitions featuring Thai clubs.",
      ],
    },
    "/thai-football": {
      th: [
        "โปรแกรมบอลไทยและผลการแข่งขัน",
        "ดูโปรแกรมและผลบอลทีมชาติไทย สโมสรไทยในถ้วยนานาชาติ ฟุตบอลถ้วยในประเทศ และไทยลีก 2 แยกตามเดือน พร้อมเวลาแข่งขันตามเวลาประเทศไทย",
      ],
      en: [
        "Thai football fixtures and results",
        "Browse monthly fixtures and results for Thailand, Thai clubs in international and domestic cups, and Thai League 2, with kickoffs in Thailand time.",
      ],
    },
    "/news": {
      th: [
        "ข่าวไทยลีกและทีมชาติไทย",
        "ติดตามข่าวสโมสรไทยลีกและทีมชาติไทย ค้นหาข่าวที่สนใจ กรองตามทีม และอ่านต่อจากแหล่งข่าวต้นฉบับ",
      ],
      en: [
        "Thai League and Thailand national team news",
        "Browse news about Thai League clubs and the Thailand national team. Search, filter by team and follow links to the original sources.",
      ],
    },
    "/help": {
      th: [
        "ช่วยเหลือและติดต่อ PP Football",
        "ติดต่อทีมงาน PP Thai League Fantasy ผ่าน Facebook หรืออีเมล อ่านวิธีเล่น กติกา นโยบายความเป็นส่วนตัว และข้อกำหนดการใช้งาน",
      ],
      en: [
        "Help and contact PP Football",
        "Contact PP Thai League Fantasy through Facebook or email. Find the beginner guide, game rules, privacy policy and terms of service.",
      ],
    },
    "/privacy": {
      th: [
        "นโยบายความเป็นส่วนตัว",
        "การเก็บ ใช้ เปิดเผย และเก็บรักษาข้อมูลบัญชีและการเล่น PP Thai League Fantasy พร้อมช่องทางติดต่อและสิทธิของคุณ",
      ],
      en: [
        "Privacy policy",
        "How PP Thai League Fantasy collects, uses, shares and retains account and game data, including your choices and how to contact us.",
      ],
    },
    "/terms": {
      th: [
        "ข้อกำหนดการใช้งาน",
        "เงื่อนไขบัญชี การเล่นอย่างเป็นธรรม กติกา ข้อมูลการแข่งขัน และการใช้บริการ PP Thai League Fantasy",
      ],
      en: [
        "Terms of service",
        "Conditions for accounts, fair play, game rules, competition data and using PP Thai League Fantasy.",
      ],
    },
  };

export function publicMetadata(
  path: PublicPath,
  language: "th" | "en",
  pageCopy = copy[path][language],
): Metadata {
  const [heading, description] = pageCopy;
  const title = `${heading} | ${SITE_NAME}`;
  const url = new URL(path, SITE_URL).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: !isPreview, follow: true },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      type: "website",
      locale: language === "th" ? "th_TH" : "en_GB",
      images: [
        { url: `${SITE_URL}/og.png`, width: 1728, height: 910, alt: SITE_NAME },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${SITE_URL}/og.png`],
    },
  };
}

export const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: SITE_URL,
  name: SITE_NAME,
  alternateName: "PP แฟนตาซีไทยลีก",
  inLanguage: "th",
  publisher: {
    "@type": "Organization",
    name: "PP Football",
    url: "https://www.ppfootball.net/",
    sameAs: ["https://www.facebook.com/ppfo0tball"],
  },
};
