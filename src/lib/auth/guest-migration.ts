import { createHash, createHmac, randomBytes } from "node:crypto";

export const OLD_ORIGIN = "https://fantasy.ppfootball.net";
export const NEW_ORIGIN = "https://ppthaileague.com";
export const HANDOFF_SECONDS = 120;

const nonce = () => randomBytes(32).toString("base64url");
const valid = (value: string | null | undefined): value is string =>
  typeof value === "string" && /^[\w-]{43}$/.test(value);
const digest = (...values: string[]) =>
  createHash("sha256").update(JSON.stringify(values)).digest("base64url");

function destination(value: string | null) {
  const home = new URL("/", NEW_ORIGIN);
  if (!value?.startsWith("/") || value.length > 4096) return home;
  try {
    const target = new URL(value, NEW_ORIGIN);
    const path = decodeURIComponent(target.pathname);
    if (
      target.origin !== NEW_ORIGIN ||
      target.username ||
      target.password ||
      path.startsWith("//") ||
      path.includes("\\") ||
      /^\/(?:api|auth|email|_next)(?:\/|$)/i.test(path)
    )
      return home;
    return target;
  } catch {
    return home;
  }
}

type Session = { id: string; guest: boolean };
type Handoff = {
  location: URL;
  cookie?: string;
  issue?: { id: string; sessionId: string };
  consume?: string;
};

// Neither host trusts a code from a URL alone. The old host must see its
// original cookie and Guest session again. The new host must see its own
// independent browser secret before it can redeem the single-use grant.
export function guestHandoff(
  url: URL,
  cookie: string | undefined,
  session: Session | null,
  secret: string,
): Handoff {
  const params = url.searchParams;
  const location = destination(params.get("returnTo"));
  const returnTo = location.pathname + location.search;
  const sign = (...parts: string[]) =>
    createHmac("sha256", secret)
      .update(JSON.stringify(["guest-migration-v1", returnTo, ...parts]))
      .digest("base64url");
  const hop = (
    origin: string,
    step: string,
    fields: Record<string, string>,
  ) => {
    const next = new URL("/api/guest-migration/" + step, origin);
    next.search = new URLSearchParams({ ...fields, returnTo }).toString();
    return next;
  };
  const old = params.get("state");
  const proof = params.get("challenge");
  const code = params.get("code");
  const key = (challenge: string, value: string) =>
    "guest-migration:" + digest(challenge, value, returnTo);

  if (url.origin === OLD_ORIGIN && session?.guest) {
    if (url.pathname === "/api/guest-migration/start") {
      const browser = nonce();
      return {
        location: hop(NEW_ORIGIN, "prepare", {
          state: sign("start", browser, session.id),
        }),
        cookie: browser,
      };
    }
    if (
      url.pathname === "/api/guest-migration/authorize" &&
      valid(cookie) &&
      valid(proof) &&
      old === sign("start", cookie, session.id) &&
      params.get("seal") === sign("authorize", old, proof)
    ) {
      const grant = nonce();
      return {
        location: hop(NEW_ORIGIN, "finish", { code: grant }),
        issue: { id: key(proof, grant), sessionId: session.id },
      };
    }
  }

  if (url.origin === NEW_ORIGIN && !session) {
    if (url.pathname === "/api/guest-migration/prepare" && valid(old)) {
      const browser = nonce();
      const challenge = digest(browser);
      return {
        location: hop(OLD_ORIGIN, "authorize", {
          state: old,
          challenge,
          seal: sign("authorize", old, challenge),
        }),
        cookie: browser,
      };
    }
    if (
      url.pathname === "/api/guest-migration/finish" &&
      valid(cookie) &&
      valid(code)
    ) {
      return { location, consume: key(digest(cookie), code) };
    }
  }
  return { location };
}
