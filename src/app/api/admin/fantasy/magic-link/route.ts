import type { NextRequest } from "next/server";

import {
  ADMIN_MAGIC_LINK_HEADER,
  ADMIN_PASSWORD_LINK_MAX_HEADER_SIZE,
  ADMIN_PASSWORD_LOGIN_PATH,
  ADMIN_WORKSPACE_PATH,
} from "@/lib/auth/admin-login-paths";
import { startAdminPasswordSession } from "@/lib/auth/admin-password";
import { getInitialInterfaceLanguage } from "@/lib/auth/preferences";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export function HEAD() {
  return new Response(null, { status: 204, headers });
}

export async function GET(request: NextRequest) {
  const encoded = request.headers.get(ADMIN_MAGIC_LINK_HEADER);
  const error =
    encoded &&
    encoded.length <= ADMIN_PASSWORD_LINK_MAX_HEADER_SIZE &&
    /^[A-Za-z0-9_-]+$/.test(encoded)
      ? await startAdminPasswordSession(
          Buffer.from(encoded, "base64url").toString("utf8"),
        )
      : "invalid";
  if (error) {
    return new Response(null, {
      status: 303,
      headers: {
        ...headers,
        Location: `${ADMIN_PASSWORD_LOGIN_PATH}?link=${error}`,
      },
    });
  }

  // A document navigation sends the Strict cookie even when the link was opened
  // from a different site and a direct HTTP redirect would withhold it.
  const language = getInitialInterfaceLanguage(
    request.cookies.get("thai-fantasy-language")?.value,
  );
  const title = language === "th" ? "เปิดหน้าแอดมิน" : "Continue to admin";
  return new Response(
    `<!doctype html>
<html lang="${language}">
  <head>
    <meta charset="utf-8">
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="refresh" content="0;url=${ADMIN_WORKSPACE_PATH}">
    <title>${title}</title>
  </head>
  <body><a href="${ADMIN_WORKSPACE_PATH}">${title}</a></body>
</html>`,
    { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } },
  );
}
