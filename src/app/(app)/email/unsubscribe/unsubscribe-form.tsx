"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";

export function UnsubscribeForm({
  unsubscribe,
}: {
  unsubscribe: (() => Promise<"done" | "invalid">) | null;
}) {
  const [status, submit, pending] = useActionState(
    async () => {
      if (!unsubscribe) return "invalid";
      try {
        return await unsubscribe();
      } catch {
        return "error";
      }
    },
    unsubscribe ? "ready" : "invalid",
  );

  if (status === "invalid") {
    return (
      <div role="status" className="grid gap-1">
        <p lang="th">ลิงก์นี้ไม่ถูกต้อง กรุณาใช้ลิงก์จากอีเมลเตือนฉบับล่าสุด</p>
        <p lang="en">
          This link is invalid. Use the link in your latest reminder.
        </p>
      </div>
    );
  }

  if (status === "done") {
    return (
      <div role="status" className="grid gap-1 text-(--green-dark)">
        <p lang="th">ยกเลิกแล้ว คุณจะไม่ได้รับอีเมลเตือนจัดทีมอีก</p>
        <p lang="en">You will no longer receive deadline reminders.</p>
      </div>
    );
  }

  return (
    <form action={submit} className="grid gap-3">
      <div className="grid gap-1">
        <p lang="th">ต้องการหยุดรับอีเมลเตือนการจัดทีมรายสัปดาห์ใช่ไหม?</p>
        <p lang="en">Stop weekly lineup reminder emails?</p>
      </div>
      {status === "error" && !pending && (
        <div role="alert" className="auth-error">
          <p lang="th">ยังยืนยันการยกเลิกไม่ได้ กรุณาลองอีกครั้ง</p>
          <p lang="en">We couldn’t confirm your request. Please try again.</p>
        </div>
      )}
      <Button
        type="submit"
        className="h-auto min-h-11 flex-wrap gap-x-2 bg-(--orange-action) py-2 whitespace-normal hover:bg-(--orange-action-hover)"
        disabled={pending}
        aria-busy={pending}
      >
        <span lang="th">{pending ? "กำลังยกเลิก…" : "ยกเลิกการแจ้งเตือน"}</span>
        <span lang="en">{pending ? "Unsubscribing…" : "Unsubscribe"}</span>
      </Button>
    </form>
  );
}
