import { NextResponse, type NextRequest, type ProxyConfig } from "next/server";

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

function pageRedirect(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (/^\/(?:api|_next)(?:\/|$)/.test(pathname)) return;

  const path = currentPath(pathname);
  const host = (request.headers.get("host") ?? request.nextUrl.hostname)
    .split(":")[0]
    .toLowerCase();
  const moving =
    process.env.VERCEL_ENV === "production" &&
    process.env.NEXT_PUBLIC_SITE_URL === origin &&
    (host === oldHost || host === "www.ppthaileague.com");

  if (!moving && path === pathname) return;
  if (
    moving &&
    host === oldHost &&
    request.method === "GET" &&
    request.cookies.has("__Secure-pp-thaileague-fantasy.session_token") &&
    request.headers.get("accept")?.includes("text/html") &&
    !/^\/(?:auth|email)(?:\/|$)/.test(path) &&
    !/\.[^/]+$/.test(path)
  ) {
    const start = new URL(`https://${oldHost}/api/guest-migration/start`);
    start.searchParams.set("returnTo", path + search);
    return NextResponse.redirect(start, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  // Assign pathname separately: a path starting with // must never set host.
  const destination = new URL(moving ? origin : request.url);
  destination.pathname = path;
  destination.search = search;
  return NextResponse.redirect(destination, {
    status: moving ? 301 : 308,
    // A cached anonymous redirect must not skip a later Guest handoff.
    headers: moving ? { "Cache-Control": "private, no-store" } : undefined,
  });
}

export function proxy(request: NextRequest) {
  if (request.method === "GET" || request.method === "HEAD") {
    const redirect = pageRedirect(request);
    if (redirect) return redirect;
  }

  // Home invokes Server Actions through the JS client (Next-Action header).
  // It has no native multipart forms. Reject unsupported form submissions
  // before Next tries to decode their action IDs and throws a render error.
  if (
    request.nextUrl.pathname === "/" &&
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
