import { NextResponse, type NextRequest, type ProxyConfig } from "next/server";
import {
  ADMIN_MAGIC_LINK_HEADER,
  ADMIN_MAGIC_LINK_REDEEM_PATH,
  ADMIN_PASSWORD_LOGIN_PATH,
  ADMIN_PASSWORD_MAX_LENGTH,
} from "@/lib/auth/admin-login-paths";
import {
  START_FANTASY_PATH,
  validatedAuthReturnTo,
} from "@/lib/auth/return-to";

const origin = "https://ppthaileague.com";
const oldHost = "fantasy.ppfootball.net";

// Config redirects run before Proxy. Resolve retired paths here so the domain
// and path change happen together even for links that predate the move.
function currentPath(path: string) {
  if (path === "/how-to-play") return "/rules";
  if (path === "/thai-league/2026-27/fixtures") return "/fixtures";
  if (/^\/match-operations(?:\/|$)/.test(path)) return `/admin/fantasy${path}`;
  return path;
}

function pageRedirect(request: NextRequest, magicLink: boolean) {
  const { pathname, search } = request.nextUrl;
  if (/^\/(?:api|_next)(?:\/|$)/.test(pathname)) return;

  const returnTargets =
    pathname === "/" ? request.nextUrl.searchParams.getAll("returnTo") : [];
  const legacyReturnTo =
    returnTargets.length === 1 ? validatedAuthReturnTo(returnTargets[0]) : null;
  const path = legacyReturnTo ? START_FANTASY_PATH : currentPath(pathname);
  const host = (request.headers.get("host") ?? request.nextUrl.hostname)
    .split(":")[0]
    .toLowerCase();
  const moving =
    process.env.VERCEL_ENV === "production" &&
    process.env.NEXT_PUBLIC_SITE_URL === origin &&
    (host === oldHost || host === "www.ppthaileague.com");

  if (!moving && path === pathname) return;

  // Assign pathname separately: a path starting with // must never set host.
  const destination = new URL(moving ? origin : request.url);
  destination.pathname = path;
  destination.search = legacyReturnTo || magicLink ? "" : search;
  if (legacyReturnTo) {
    destination.searchParams.set("returnTo", legacyReturnTo);
  }

  if (
    moving &&
    !magicLink &&
    host === oldHost &&
    request.method === "GET" &&
    request.cookies.has("__Secure-pp-thaileague-fantasy.session_token") &&
    request.headers.get("accept")?.includes("text/html") &&
    !/^\/(?:auth|email)(?:\/|$)/.test(path) &&
    !/\.[^/]+$/.test(path)
  ) {
    const start = new URL(`https://${oldHost}/api/guest-migration/start`);
    start.searchParams.set("returnTo", path + destination.search);
    return NextResponse.redirect(start, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  return NextResponse.redirect(destination, {
    status: moving ? 301 : legacyReturnTo ? 307 : 308,
    // A cached anonymous redirect must not skip a later Guest handoff.
    headers: moving
      ? {
          "Cache-Control": "private, no-store",
          ...(magicLink && { "Referrer-Policy": "no-referrer" }),
        }
      : undefined,
  });
}

export function proxy(request: NextRequest) {
  if (request.method === "GET" || request.method === "HEAD") {
    const magicLink =
      request.nextUrl.pathname === ADMIN_PASSWORD_LOGIN_PATH &&
      request.nextUrl.searchParams.has("p");
    const redirect = pageRedirect(request, magicLink);
    if (redirect) return redirect;
    if (magicLink) {
      if (
        request.method === "HEAD" ||
        request.headers.has("next-router-prefetch") ||
        request.headers.get("purpose")?.includes("prefetch") ||
        request.headers.get("sec-purpose")?.includes("prefetch")
      ) {
        return new NextResponse(null, {
          status: 204,
          headers: { "Cache-Control": "no-store" },
        });
      }

      const [password, ...duplicates] =
        request.nextUrl.searchParams.getAll("p");
      const headers = new Headers(request.headers);
      // Forward the password without using a URL or putting Unicode in a header.
      headers.set(
        ADMIN_MAGIC_LINK_HEADER,
        !duplicates.length &&
          password &&
          password.length <= ADMIN_PASSWORD_MAX_LENGTH
          ? Buffer.from(password, "utf8").toString("base64url")
          : "",
      );
      const destination = new URL(ADMIN_MAGIC_LINK_REDEEM_PATH, request.url);
      return NextResponse.rewrite(destination, { request: { headers } });
    }
  }

  // The entry pages have no native multipart forms. Reject unsupported form
  // submissions before Next tries to decode a Server Action ID.
  if (
    (request.nextUrl.pathname === "/" ||
      request.nextUrl.pathname === START_FANTASY_PATH) &&
    request.method === "POST" &&
    !request.headers.has("next-action") &&
    request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("multipart/form-data")
  ) {
    return new NextResponse("Unsupported form submission.", {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/start-fantasy",
    "/admin/fantasy/login",
    "/how-to-play",
    "/thai-league/2026-27/fixtures",
    "/match-operations/:path*",
    {
      source: "/((?!api(?:/|$)|_next(?:/|$)).*)",
      has: [
        {
          type: "host",
          value: "(?:fantasy\\.ppfootball\\.net|www\\.ppthaileague\\.com)",
        },
      ],
    },
  ],
} satisfies ProxyConfig;
