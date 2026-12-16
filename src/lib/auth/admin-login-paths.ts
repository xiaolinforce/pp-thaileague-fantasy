export const ADMIN_WORKSPACE_PATH = "/admin/fantasy";
export const ADMIN_PASSWORD_LOGIN_PATH = `${ADMIN_WORKSPACE_PATH}/login`;
export const ADMIN_MAGIC_LINK_REDEEM_PATH = "/api/admin/fantasy/magic-link";
export const ADMIN_MAGIC_LINK_HEADER = "x-pp-admin-magic-link";
export const ADMIN_PASSWORD_MAX_LENGTH = 256;
// A UTF-16 code unit can use up to three UTF-8 bytes and four base64url bytes.
export const ADMIN_PASSWORD_LINK_MAX_HEADER_SIZE =
  ADMIN_PASSWORD_MAX_LENGTH * 4;

export type AdminPasswordError = "invalid" | "limited" | "unavailable";

export function parseAdminPasswordError(
  value: unknown,
): AdminPasswordError | null {
  if (value === "invalid" || value === "limited" || value === "unavailable")
    return value;
  return null;
}
