import "server-only";
import { cookies } from "next/headers";

const path = "/admin/fantasy/reminders";
const cookie = "pp-reminder-notice";

// URL parameters alone cannot establish that a batch or test succeeded.
// Keep only the latest action result for the redirect, never recipient data.
export async function destination(
  gameweekNumber: number,
  audience: string,
  notice: string,
  campaignId?: string,
) {
  const token = crypto.randomUUID();
  const query = new URLSearchParams({
    gw: String(gameweekNumber),
    audience,
    notice: token,
  });
  (await cookies()).set(
    cookie,
    [token, gameweekNumber, audience, notice, campaignId].join("|"),
    {
      path,
      maxAge: 90,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    },
  );
  return `${path}?${query}`;
}

export async function reminderNotice(
  id: string | string[] | undefined,
  gameweekNumber: number | undefined,
  audience: string,
  campaignId?: string,
) {
  if (typeof id !== "string" || !id) return;
  const value = (await cookies()).get(cookie)?.value;
  if (!value) return;
  const [token, week, group, notice, campaign] = value.split("|");
  if (id !== token || week !== String(gameweekNumber) || group !== audience)
    return;
  if (campaign && campaign !== campaignId) return;
  return notice;
}
