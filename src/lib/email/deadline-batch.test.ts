import assert from "node:assert/strict";
import test from "node:test";
import {
  deadlineBatchNotice,
  reminderDeadlineIsCurrent,
  type DeadlineBatchResult,
} from "./deadline-batch.ts";

test("a reminder needs the original open deadline immediately before dispatch", () => {
  const snapshot = new Date("2026-12-13T12:00:00Z");
  const before = snapshot.getTime() - 10_000;
  const canSend = (deadline: Date, status = "open", now = before) =>
    reminderDeadlineIsCurrent(status, deadline, snapshot, now);
  assert.ok(canSend(new Date(snapshot)));
  assert.equal(canSend(new Date(before + 5_000)), false);
  assert.equal(canSend(new Date(before + 60_000)), false);
  assert.equal(canSend(snapshot, "provisional"), false);
  assert.equal(canSend(snapshot, "open", snapshot.getTime()), false);
  assert.equal(canSend(snapshot, "open", snapshot.getTime() + 1), false);
});

test("only a fully accepted batch reports success", () => {
  const notice = (result: Partial<DeadlineBatchResult>) =>
    deadlineBatchNotice({
      claimed: 2,
      accepted: 0,
      failed: 0,
      skipped: 0,
      deferred: 0,
      uncertain: 0,
      staleDeadline: false,
      ...result,
    });
  assert.equal(notice({ claimed: 0 }), "send-no-pending");
  assert.equal(notice({}), "send-error");
  assert.equal(notice({ accepted: 2 }), "send-batch-complete");
  assert.equal(notice({ failed: 2 }), "send-error");
  assert.equal(notice({ skipped: 2 }), "send-skipped");
  assert.equal(notice({ accepted: 1, failed: 1 }), "send-partial");
  assert.equal(notice({ accepted: 1, skipped: 1 }), "send-partial");
  assert.equal(notice({ failed: 1, deferred: 1 }), "send-rate-limited");
  assert.equal(notice({ uncertain: 1, deferred: 1 }), "send-uncertain");
  assert.equal(
    notice({ accepted: 1, staleDeadline: true, deferred: 1 }),
    "send-stale",
  );
});
