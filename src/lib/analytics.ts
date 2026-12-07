import { SITE_URL } from "./seo.ts";

export const ANALYTICS_ID =
  process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || "G-BRD4T65GNK";
export const CONSENT_KEY = "pp-fantasy-analytics";
export const SIGNUP_COOKIE = "pp-fantasy-sign-up";
export type AnalyticsEvent = "guest_start" | "sign_up" | "first_squad_saved";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fantasyAnalyticsEnabled?: boolean;
  }
}

export function analyticsPath(path: string): string | null {
  const clean = path.split(/[?#]/)[0];
  if (/^\/(admin|auth|api|email|upgrade)(\/|$)/.test(clean)) return null;
  if (/^\/leagues\/[^/]+/.test(clean)) return "/leagues/detail";
  if (/^\/news\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean)) return "/news/detail";
  return [
    "/",
    "/start-fantasy",
    "/rules",
    "/help",
    "/privacy",
    "/terms",
    "/team",
    "/points",
    "/fixtures",
    "/standings",
    "/thai-football",
    "/news",
    "/leagues",
    "/profile",
    "/settings",
  ].includes(clean)
    ? clean
    : null;
}

export function analyticsPage(origin: string, pathname: string) {
  if (origin !== SITE_URL) return null;
  const path = analyticsPath(pathname);
  return path
    ? { page_location: `${SITE_URL}${path}`, page_title: path }
    : null;
}

export function hasAnalyticsConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

export function trackEvent(name: AnalyticsEvent) {
  if (
    typeof window === "undefined" ||
    !window.fantasyAnalyticsEnabled ||
    !hasAnalyticsConsent() ||
    !window.gtag
  )
    return;
  const page = analyticsPage(window.location.origin, window.location.pathname);
  if (!page) return;
  window.gtag("event", name, { ...page, page_referrer: "" });
}
