export const DEFAULT_AUTH_RETURN_TO = "/team";
export const START_FANTASY_PATH = "/start-fantasy";

const allowedAppPath =
  /^\/(?:team|points|leagues(?:\/[^/?#]+)?|fixtures|profile|settings|rules|help|privacy|terms)(?:[/?#]|$)/;

export function validatedAuthReturnTo(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const candidate = value.trim();
  if (!allowedAppPath.test(candidate)) return null;

  try {
    const decoded = decodeURIComponent(candidate);
    if (decoded.includes("\\") || decoded.startsWith("//")) return null;

    // Check where URL parsing actually lands, including dot-segment removal.
    const origin = "https://local.invalid";
    const target = new URL(candidate, origin);
    return target.origin === origin && allowedAppPath.test(target.pathname)
      ? candidate
      : null;
  } catch {
    return null;
  }
}

export function normalizeAuthReturnTo(value: unknown) {
  return validatedAuthReturnTo(value) ?? DEFAULT_AUTH_RETURN_TO;
}

export function startFantasyHref(value?: unknown) {
  const returnTo = normalizeAuthReturnTo(value);
  return returnTo === DEFAULT_AUTH_RETURN_TO
    ? START_FANTASY_PATH
    : `${START_FANTASY_PATH}?returnTo=${encodeURIComponent(returnTo)}`;
}

export function authCompleteHref(returnTo: string) {
  return returnTo === DEFAULT_AUTH_RETURN_TO
    ? "/auth/complete"
    : `/auth/complete?returnTo=${encodeURIComponent(returnTo)}`;
}
