import { handleOwnershipHeartbeatCheck } from "@/lib/observability/ownership-heartbeat-check";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleOwnershipHeartbeatCheck(request, process.env.CRON_SECRET);
}
