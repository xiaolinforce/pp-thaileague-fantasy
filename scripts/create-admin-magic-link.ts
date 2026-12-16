import { ADMIN_PASSWORD_LOGIN_PATH } from "../src/lib/auth/admin-login-paths.ts";
import {
  adminMagicLinkSigningKey,
  issueAdminMagicLinkToken,
} from "../src/lib/auth/admin-password-token.ts";

const userId = process.env.FANTASY_ADMIN_PASSWORD_USER_ID?.trim();
const key =
  userId &&
  adminMagicLinkSigningKey(process.env.FANTASY_ADMIN_MAGIC_LINK_SECRET, userId);
const site = URL.parse(process.env.NEXT_PUBLIC_SITE_URL ?? "");
const local =
  site?.protocol === "http:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);

if (!key || !site || (site.protocol !== "https:" && !local)) {
  console.error(
    "Set FANTASY_ADMIN_MAGIC_LINK_SECRET (64 hex characters), FANTASY_ADMIN_PASSWORD_USER_ID, and NEXT_PUBLIC_SITE_URL (HTTPS or localhost).",
  );
  process.exitCode = 1;
} else {
  const link = new URL(ADMIN_PASSWORD_LOGIN_PATH, site.origin);
  link.searchParams.set("p", issueAdminMagicLinkToken(key));
  console.log(link.href);
}
