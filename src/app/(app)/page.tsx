import { redirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo-server";
import { websiteSchema } from "@/lib/seo";

export const generateMetadata = () => pageMetadata("/");

import OnboardingClient from "@/app/onboarding-client";
import { getCurrentFantasyIdentity } from "@/lib/auth/context";
import { NEW_ORIGIN, OLD_ORIGIN } from "@/lib/auth/guest-migration";
import { authFeatures } from "@/lib/auth/server";
import { checkEmailAvailabilityAction } from "@/app/auth-email-actions";
import { authCompleteHref, normalizeAuthReturnTo } from "@/lib/auth/return-to";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const query = await searchParams;
  const returnTo = normalizeAuthReturnTo(query.returnTo);
  const identity = await getCurrentFantasyIdentity();
  if (identity?.manager && identity.team) redirect(returnTo);
  if (identity) redirect(authCompleteHref(returnTo));
  const guestRecoveryHref =
    process.env.VERCEL_ENV === "production" &&
    process.env.NEXT_PUBLIC_SITE_URL === NEW_ORIGIN
      ? `${OLD_ORIGIN}/api/guest-migration/start?${new URLSearchParams({ returnTo })}`
      : undefined;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteSchema).replace(/</g, "\\u003c"),
        }}
      />
      <OnboardingClient
        guestRecoveryHref={guestRecoveryHref}
        emailEnabled={authFeatures.email}
        emailAvailable={await checkEmailAvailabilityAction()}
        googleEnabled={authFeatures.google}
        turnstileSiteKey={authFeatures.turnstileSiteKey}
        returnTo={returnTo}
      />
    </>
  );
}
