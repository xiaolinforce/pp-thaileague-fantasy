export function reminderDeadlineIsCurrent(
  status: string,
  deadline: Date,
  snapshot: Date,
  now: number,
) {
  return (
    status === "open" &&
    deadline.getTime() === snapshot.getTime() &&
    deadline.getTime() > now
  );
}

export type DeadlineBatchResult = {
  claimed: number;
  accepted: number;
  skipped: number;
  failed: number;
  uncertain: number;
  deferred: number;
  staleDeadline: boolean;
};

export function deadlineBatchNotice(result: DeadlineBatchResult) {
  if (result.uncertain) return "send-uncertain";
  if (result.staleDeadline) return "send-stale";
  if (result.deferred) return "send-rate-limited";
  if (result.failed) return result.accepted ? "send-partial" : "send-error";
  if (result.skipped) return result.accepted ? "send-partial" : "send-skipped";
  if (!result.claimed) return "send-no-pending";
  return result.accepted === result.claimed
    ? "send-batch-complete"
    : "send-error";
}
