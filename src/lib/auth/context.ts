import "server-only";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/db";
import {
  authUsers,
  fantasyManagers,
  fantasySeasons,
  fantasyTeams,
} from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { ADMIN_PASSWORD_LOGIN_PATH } from "@/lib/auth/admin-login-paths";
import {
  getAdminPasswordUser,
  isAdminPasswordEnabled,
} from "@/lib/auth/admin-password";
import { startFantasyHref, START_FANTASY_PATH } from "@/lib/auth/return-to";
import { ensureFantasyProfile } from "@/lib/fantasy/provisioning";
import { FANTASY_SEASON_SLUG } from "@/lib/fantasy/season";

export const getAuthSession = cache(async function getAuthSession() {
  return auth.api.getSession({ headers: await headers() });
});

export const getCurrentFantasyIdentity = cache(
  async function getCurrentFantasyIdentity() {
    const session = await getAuthSession();
    if (!session) return null;
    const [season, manager] = await Promise.all([
      db.query.fantasySeasons.findFirst({
        where: eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
      }),
      db.query.fantasyManagers.findFirst({
        where: eq(fantasyManagers.authUserId, session.user.id),
      }),
    ]);
    const team =
      season && manager
        ? await db.query.fantasyTeams.findFirst({
            where: and(
              eq(fantasyTeams.fantasySeasonId, season.id),
              eq(fantasyTeams.managerId, manager.id),
            ),
          })
        : null;
    return {
      authSession: session,
      user: session.user,
      session: session.session,
      manager: manager ?? null,
      team: team ?? null,
      season: season ?? null,
      isAnonymous: Boolean(
        (session.user as typeof session.user & { isAnonymous?: boolean | null })
          .isAnonymous,
      ),
      role: String(
        (session.user as typeof session.user & { role?: string }).role ??
          "member",
      ),
    };
  },
);

export const requireFantasyProfile = cache(async function requireFantasyProfile(
  returnTo?: string,
) {
  const identity = await getCurrentFantasyIdentity();
  if (!identity) redirect(startFantasyHref(returnTo));
  return {
    session: identity.authSession,
    ...(await ensureFantasyProfile({
      authUserId: identity.user.id,
      isAnonymous: identity.isAnonymous,
      existing: {
        manager: identity.manager,
        team: identity.team,
        season: identity.season,
      },
    })),
    isAnonymous: identity.isAnonymous,
  };
});

export const requireAdmin = cache(async function requireAdmin() {
  const passwordUser = await getAdminPasswordUser();
  if (passwordUser) {
    return {
      user: passwordUser,
      accessMode: "password" as const,
      auditActor: `Admin password login (${passwordUser.id})`,
    };
  }

  const session = await getAuthSession();
  const loginPath = isAdminPasswordEnabled() ? ADMIN_PASSWORD_LOGIN_PATH : null;
  if (!session) redirect(loginPath ?? START_FANTASY_PATH);
  const account = await db.query.authUsers.findFirst({
    where: eq(authUsers.id, session.user.id),
    columns: { role: true, isAnonymous: true },
  });
  if (account?.role !== "admin" || account.isAnonymous)
    redirect(loginPath ?? "/team");
  return {
    user: session.user,
    accessMode: "account" as const,
    auditActor: `${session.user.email} (${session.user.id})`,
  };
});
