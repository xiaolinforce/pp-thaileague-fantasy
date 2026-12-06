import { makeSignature } from "better-auth/crypto";
import { and, eq, gt } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/db";
import { authSessions, authUsers, authVerifications } from "@/db/schema";
import {
  guestHandoff,
  HANDOFF_SECONDS,
  NEW_ORIGIN,
  OLD_ORIGIN,
} from "@/lib/auth/guest-migration";
import { auth } from "@/lib/auth/server";

const browserCookie = "__Host-pp-guest-migration";
const cookieOptions = {
  secure: true,
  httpOnly: true,
  sameSite: "lax",
  path: "/",
} as const;
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

async function redeem(id: string) {
  // DELETE RETURNING has one winner, even for concurrent requests.
  const [grant] = await db
    .delete(authVerifications)
    .where(
      and(
        eq(authVerifications.id, id),
        eq(authVerifications.identifier, id),
        gt(authVerifications.expiresAt, new Date()),
      ),
    )
    .returning({ sessionId: authVerifications.value });
  if (!grant) return;

  const [session] = await db
    .select({ token: authSessions.token, expiresAt: authSessions.expiresAt })
    .from(authSessions)
    .innerJoin(authUsers, eq(authUsers.id, authSessions.userId))
    .where(
      and(
        eq(authSessions.id, grant.sessionId),
        gt(authSessions.expiresAt, new Date()),
        eq(authUsers.isAnonymous, true),
        eq(authUsers.role, "member"),
      ),
    );
  return session;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const secret = process.env.BETTER_AUTH_SECRET;
  if (
    request.method !== "GET" ||
    process.env.VERCEL_ENV !== "production" ||
    process.env.NEXT_PUBLIC_SITE_URL !== NEW_ORIGIN ||
    !secret ||
    ![OLD_ORIGIN, NEW_ORIGIN].includes(url.origin) ||
    request.headers.get("host") !== url.host
  )
    return new Response(null, { status: 404, headers });

  const current = await auth.api.getSession({
    headers: request.headers,
    query: { disableRefresh: true, disableCookieCache: true },
  });
  const handoff = guestHandoff(
    url,
    request.cookies.get(browserCookie)?.value,
    current
      ? {
          id: current.session.id,
          guest:
            "isAnonymous" in current.user &&
            current.user.isAnonymous === true &&
            current.user.role === "member",
        }
      : null,
    secret,
  );
  const response = NextResponse.redirect(handoff.location, {
    status: 302,
    headers,
  });
  if (handoff.cookie || handoff.issue || handoff.consume) {
    response.cookies.set(browserCookie, handoff.cookie ?? "", {
      ...cookieOptions,
      maxAge: handoff.cookie ? HANDOFF_SECONDS : 0,
    });
  }
  if (handoff.issue) {
    const { id, sessionId } = handoff.issue;
    await db.insert(authVerifications).values({
      id,
      identifier: id,
      value: sessionId,
      expiresAt: new Date(Date.now() + HANDOFF_SECONDS * 1000),
    });
  }
  if (handoff.consume) {
    const session = await redeem(handoff.consume);
    if (session) {
      // Reuse the verified Guest session, so sign-out invalidates both hosts.
      // Match Better Auth's signed cookie format and original expiration.
      const context = await auth.$context;
      const signature = await makeSignature(session.token, context.secret);
      response.cookies.set(
        context.authCookies.sessionToken.name,
        session.token + "." + signature,
        { ...cookieOptions, expires: session.expiresAt },
      );
    }
  }
  return response;
}
