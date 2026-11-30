import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { revalidateTag } from "next/cache";

import { reconcileOpenFantasyPlayerOwnership } from "@/lib/fantasy/ownership-service";
import { recordOwnershipHeartbeat } from "@/lib/observability/ownership-heartbeat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return runOwnershipMaintenance(request, process.env.CRON_SECRET);
}

export async function POST(request: Request) {
  return runOwnershipMaintenance(request, process.env.OWNERSHIP_CRON_SECRET);
}

async function runOwnershipMaintenance(
  request: Request,
  secret: string | undefined,
) {
  if (!secret) {
    console.error("Fantasy ownership maintenance secret is missing.");
    return Response.json(
      { code: "maintenance_not_configured", ok: false },
      { status: 503 },
    );
  }

  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return Response.json({ code: "unauthorized", ok: false }, { status: 401 });
  }

  try {
    const result = await reconcileOpenFantasyPlayerOwnership();
    revalidateTag("fantasy-ownership", "max");
    await recordOwnershipHeartbeat();

    const log = {
      event: "fantasy_ownership_refreshed",
      method: request.method,
      ...result,
    };
    console.info(JSON.stringify(log));
    Sentry.logger.info("Fantasy ownership refreshed", log);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    Sentry.captureException(error, { tags: { job: "fantasy-ownership" } });
    console.error("Fantasy ownership maintenance failed.");
    await Sentry.flush(2_000);
    return Response.json(
      { code: "maintenance_failed", ok: false },
      { status: 500 },
    );
  }
}
