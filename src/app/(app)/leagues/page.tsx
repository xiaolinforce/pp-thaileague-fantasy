import { FantasySignIn } from "@/app/fantasy-sign-in";
import { AppShell } from "@/components/fantasy/app-shell";
import { getLeagueOverview } from "@/data/leagues";
import { getAuthSession } from "@/lib/auth/context";
import {
  LEAGUE_INVITE_CODE_LENGTH,
  normalizeLeagueInviteCode,
} from "@/lib/fantasy/leagues";
import { previewPrivateLeagueInviteAction } from "./actions";
import { LeagueOverview } from "./client";

export default async function LeaguesPage({
  searchParams,
}: {
  searchParams: Promise<{ join?: string | string[] }>;
}) {
  const { join } = await searchParams;
  const inviteCode =
    typeof join === "string" ? normalizeLeagueInviteCode(join) : "";
  const returnTo = inviteCode
    ? `/leagues?join=${encodeURIComponent(inviteCode)}`
    : "/leagues";
  if (!(await getAuthSession())) {
    return <FantasySignIn returnTo={returnTo} />;
  }
  const overview = await getLeagueOverview();
  const invite =
    inviteCode && !overview.isGuest && !overview.readOnly
      ? await previewPrivateLeagueInviteAction({ inviteCode })
      : undefined;

  return (
    <AppShell>
      <main id="main-content" className="content product-content league-page">
        <h1 className="sr-only">ลีก</h1>
        <LeagueOverview
          key={returnTo}
          overview={overview}
          invite={
            invite &&
            !invite.ok &&
            inviteCode.length <= LEAGUE_INVITE_CODE_LENGTH
              ? { ...invite, inviteCode }
              : invite
          }
          upgradeReturnTo={
            overview.isGuest && inviteCode ? returnTo : undefined
          }
        />
      </main>
    </AppShell>
  );
}
