import { handleOwnershipHeartbeatCheck } from "@/lib/observability/ownership-heartbeat-check";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleOwnershipHeartbeatCheck(request, process.env.READINESS_SECRET);
}
