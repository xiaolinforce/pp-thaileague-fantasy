import HelpPage from "@/components/public/help-page";
import { NEW_ORIGIN, OLD_ORIGIN } from "@/lib/auth/guest-migration";
import { DEFAULT_AUTH_RETURN_TO } from "@/lib/auth/return-to";
import { pageMetadata } from "@/lib/seo-server";

export const generateMetadata = () => pageMetadata("/help");

export default function HelpRoute() {
  const guestRecoveryHref =
    process.env.VERCEL_ENV === "production" &&
    process.env.NEXT_PUBLIC_SITE_URL === NEW_ORIGIN
      ? `${OLD_ORIGIN}/api/guest-migration/start?${new URLSearchParams({ returnTo: DEFAULT_AUTH_RETURN_TO })}`
      : undefined;

  return <HelpPage guestRecoveryHref={guestRecoveryHref} />;
}
