"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/fantasy/i18n";
import { useAppIdentity } from "@/components/fantasy/identity";
import {
  ANALYTICS_ID,
  CONSENT_KEY,
  SIGNUP_COOKIE,
  analyticsPage,
  analyticsPath,
  trackEvent,
} from "@/lib/analytics";
import { SITE_URL } from "@/lib/seo";
import styles from "./public.module.css";

function consentSnapshot() {
  // Development shows the banner on any origin for design work; analyticsPage
  // still rejects non-production origins, so GA never loads locally.
  if (
    (process.env.NODE_ENV !== "development" &&
      window.location.origin !== SITE_URL) ||
    !/^G-[A-Z0-9]+$/.test(ANALYTICS_ID)
  )
    return "unavailable";
  try {
    return localStorage.getItem(CONSENT_KEY) || "unset";
  } catch {
    return "denied";
  }
}
function subscribeConsent(notify: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key !== CONSENT_KEY) return;
    if (window.gtag) window.location.reload();
    else notify();
  };
  window.addEventListener("storage", sync);
  window.addEventListener("fantasy-consent", notify);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener("fantasy-consent", notify);
  };
}

export function AnalyticsConsent() {
  const pathname = usePathname();
  const identity = useAppIdentity();
  const { language } = useLanguage();
  const th = language === "th";
  const choice = useSyncExternalStore(
    subscribeConsent,
    consentSnapshot,
    () => "unavailable",
  );
  const available = choice !== "unavailable";
  const [editing, setEditing] = useState(false);
  const lastPage = useRef<string | null>(null);
  // Toasts rise above the bar while it is open; see components/ui/sonner.tsx.
  const measureBanner = useCallback((banner: HTMLElement) => {
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty("--consent-height", `${banner.offsetHeight}px`),
    );
    observer.observe(banner, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.style.removeProperty("--consent-height");
    };
  }, []);

  useEffect(() => {
    const page = analyticsPage(window.location.origin, pathname);
    const enabled =
      available &&
      choice === "granted" &&
      identity?.role !== "admin" &&
      Boolean(page);
    window.fantasyAnalyticsEnabled = enabled;
    (window as unknown as Record<string, unknown>)[
      `ga-disable-${ANALYTICS_ID}`
    ] = !enabled;
    if (!enabled || !page) {
      lastPage.current = null;
      return;
    }
    if (!window.gtag) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () {
        // Preserve the documented gtag command queue's Arguments shape.
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag("consent", "default", {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
      window.gtag("js", new Date());
      window.gtag("config", ANALYTICS_ID, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_domain: "none",
        cookie_expires: 60 * 60 * 24 * 90,
        ...page,
        page_referrer: "",
      });
      const script = document.createElement("script");
      script.id = "fantasy-analytics";
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`;
      document.head.appendChild(script);
    }
    const previous = document.referrer
      ? (() => {
          try {
            return new URL(document.referrer).origin;
          } catch {
            return "";
          }
        })()
      : "";
    const view = { ...page, page_referrer: previous };
    window.gtag("set", view);
    if (lastPage.current !== pathname) {
      window.gtag("event", "page_view", view);
      lastPage.current = pathname;
    }
    if (
      identity &&
      !identity.isGuest &&
      document.cookie.split("; ").includes(`${SIGNUP_COOKIE}=1`)
    ) {
      document.cookie = `${SIGNUP_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
      trackEvent("sign_up");
    }
  }, [available, choice, identity, pathname]);

  function choose(value: "granted" | "denied") {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {
      return;
    }
    document.cookie = `${CONSENT_KEY}=${value}; Max-Age=7776000; Path=/; SameSite=Lax; Secure`;
    window.dispatchEvent(new Event("fantasy-consent"));
    setEditing(false);
    if (value === "denied" && window.gtag) {
      // Reload removes the already-loaded library and its automatic listeners.
      for (const cookie of document.cookie.split(";")) {
        const name = cookie.split("=")[0].trim();
        if (name === "_ga" || name.startsWith("_ga_"))
          document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
      }
      window.location.reload();
    }
  }

  if (!available || identity?.role === "admin" || !analyticsPath(pathname))
    return null;
  if (choice !== "unset" && !editing)
    return pathname === "/privacy" || pathname === "/settings" ? (
      <div className="main-shell">
        <div className={styles.consentManage}>
          <Button
            variant="outline"
            className="min-h-11 h-auto"
            onClick={() => setEditing(true)}
          >
            {th ? "ตั้งค่าคุกกี้วิเคราะห์" : "Analytics cookie settings"}
          </Button>
        </div>
      </div>
    ) : null;
  return (
    <aside
      ref={measureBanner}
      className={styles.consent}
      aria-label={th ? "คุกกี้วิเคราะห์" : "Analytics cookies"}
      data-localize="off"
    >
      <div className={styles.consentInner}>
        <span className={styles.consentIcon} aria-hidden="true">
          <Cookie />
        </span>
        <p className={styles.consentText}>
          {th
            ? "เว็บไซต์นี้ใช้คุกกี้วิเคราะห์ เพื่อพัฒนาประสบการณ์และเพิ่มประสิทธิภาพการใช้งานให้กับผู้ใช้ คุณใช้งานเว็บได้ตามปกติแม้ไม่อนุญาต และเปลี่ยนการตั้งค่าได้ทุกเมื่อ อ่าน "
            : "This website uses analytics cookies to improve your experience and make the site work better. You can keep using the site without allowing them and change your choice at any time. Read our "}
          <Link href="/privacy">
            {th ? "นโยบายความเป็นส่วนตัว" : "Privacy Policy"}
          </Link>
          {th ? " เพิ่มเติมได้" : " for more details."}
        </p>
        <div className={styles.consentActions}>
          <Button
            className={styles.consentDecline}
            onClick={() => choose("denied")}
          >
            {th ? "ไม่อนุญาต" : "Decline"}
          </Button>
          <Button
            className={styles.consentAllow}
            onClick={() => choose("granted")}
          >
            {th ? "อนุญาต" : "Allow"}
          </Button>
        </div>
      </div>
    </aside>
  );
}
