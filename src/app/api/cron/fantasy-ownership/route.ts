import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { revalidateTag } from "next/cache";

import { reconcileOpenFantasyPlayerOwnership } from "@/lib/fantasy/ownership-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const vercelSecret = process.env.CRON_SECRET;
  const legacySecret = process.env.OWNERSHIP_CRON_SECRET;
  if (!vercelSecret && !legacySecret) {
    console.error("Fantasy ownership maintenance secrets are missing.");
    return Response.json(
      { code: "maintenance_not_configured", ok: false },
      { status: 503 },
    );
  }

  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const matchesSecret = (secret: string | undefined) => {
    if (!secret) return false;
    const expected = Buffer.from(`Bearer ${secret}`);
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  };
  const scheduler = matchesSecret(vercelSecret)
    ? "vercel"
    : matchesSecret(legacySecret)
      ? "cron-job.org"
      : null;
  if (!scheduler) {
    return Response.json({ code: "unauthorized", ok: false }, { status: 401 });
  }

  try {
    const result = await reconcileOpenFantasyPlayerOwnership();
    revalidateTag("fantasy-ownership", "max");

    const log = {
      event: "fantasy_ownership_refreshed",
      method: request.method,
      scheduler,
      ...result,
    };
    console.info(JSON.stringify(log));
    Sentry.logger.info("Fantasy ownership refreshed", log);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { job: "fantasy-ownership", scheduler },
    });
    console.error("Fantasy ownership maintenance failed.");
    await Sentry.flush(2_000);
    return Response.json(
      { code: "maintenance_failed", ok: false },
      { status: 500 },
    );
  }
}
