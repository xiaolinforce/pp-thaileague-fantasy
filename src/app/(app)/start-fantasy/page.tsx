import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { checkEmailAvailabilityAction } from "@/app/auth-email-actions";
import OnboardingClient from "@/app/onboarding-client";
import { getCurrentFantasyIdentity } from "@/lib/auth/context";
import { authCompleteHref, normalizeAuthReturnTo } from "@/lib/auth/return-to";
import { authFeatures } from "@/lib/auth/server";
import { getRequestLanguage } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const language = await getRequestLanguage();
  return {
    title:
      language === "th"
        ? "เริ่มเล่นแฟนตาซีไทยลีก | PP Thai League Fantasy"
        : "Start playing | PP Thai League Fantasy",
    robots: { index: false, follow: false },
  };
}

export default async function StartFantasyPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo: destination } = await searchParams;
  const returnTo = normalizeAuthReturnTo(destination);
  const identity = await getCurrentFantasyIdentity();
  if (identity?.manager && identity.team) redirect(returnTo);
  if (identity) redirect(authCompleteHref(returnTo));

  return (
    <OnboardingClient
      emailEnabled={authFeatures.email}
      emailAvailable={await checkEmailAvailabilityAction()}
      googleEnabled={authFeatures.google}
      turnstileSiteKey={authFeatures.turnstileSiteKey}
      returnTo={returnTo}
    />
  );
}
