"use client";

import { useActionState, useRef, useState } from "react";
import { operateMatchGameweek } from "@/app/fantasy-actions";
import { useLanguage } from "@/components/fantasy/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminActionButton } from "../admin-action-button";
import styles from "../admin.module.css";

const messages: Record<string, [string, string]> = {
  INCOMPLETE: [
    "ยังมีแมตช์ที่แข่งไม่จบ หรือข้อมูลนักเตะและคะแนนยังไม่ครบ",
    "Fixtures, player statistics or scores are incomplete.",
  ],
  KICKOFF: [
    "ยังไม่ถึงเวลาเริ่มการแข่งขันของ GW นี้",
    "The first fixture in this Gameweek has not started.",
  ],
  STATUS: ["ตรวจสถานะ Gameweek อีกครั้ง", "Check the current Gameweek status."],
  LOCKED: [
    "ล็อกทีมและปรับคะแนนเป็น Provisional แล้ว",
    "Selections locked and scores are provisional.",
  ],
  FINAL: ["ยืนยันคะแนน Final แล้ว", "Scores are final."],
};

/** Lock or finalize the selected Gameweek after an explicit confirmation. */
export function MatchLifecycle({
  gameweekId,
  number,
  status,
}: {
  gameweekId: string;
  number: number;
  status: string;
}) {
  const { language } = useLanguage();
  const [state, action, pending] = useActionState(operateMatchGameweek, {
    outcome: "",
  });
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  if (!(status === "open" || status === "provisional")) return null;
  const lock = status === "open";
  const english = language === "en";
  const label = lock
    ? english
      ? `Lock GW ${number} and open the next Gameweek`
      : `ล็อก GW ${number} และเปิด Gameweek ถัดไป`
    : english
      ? `Finalize GW ${number} scores`
      : `ยืนยันคะแนน Final ของ GW ${number}`;
  const description = lock
    ? english
      ? `Lock every squad for GW ${number} once its first match has kicked off, then open the next Gameweek. Managers can no longer edit this Gameweek.`
      : `ล็อกทีมทั้งหมดของ GW ${number} เมื่อแมตช์แรกเริ่มแข่งแล้ว และเปิด Gameweek ถัดไป ผู้เล่นจะแก้ทีมใน GW นี้ไม่ได้อีก`
    : english
      ? `Recalculate GW ${number} and finalize scores for every team. Import every match before continuing.`
      : `คำนวณคะแนน GW ${number} ใหม่และยืนยันเป็น Final สำหรับทุกทีม นำเข้าสถิติให้ครบทุกแมตช์ก่อนดำเนินการ`;
  const message = messages[state.outcome]?.[english ? 1 : 0];
  const succeeded = state.outcome === "LOCKED" || state.outcome === "FINAL";

  return (
    <form ref={form} action={action} className={styles.lifecycle}>
      <input type="hidden" name="gameweekId" value={gameweekId} />
      <input type="hidden" name="operation" value={lock ? "lock" : "final"} />
      <div className={styles.actions}>
        <AdminActionButton
          type="button"
          className={lock ? "secondary-button" : "primary-button"}
          pending={pending}
          onClick={() => setConfirming(true)}
        >
          <span data-localize="off">{label}</span>
        </AdminActionButton>
      </div>
      {message ? (
        <p
          role={succeeded ? "status" : "alert"}
          className={`${styles.feedback} ${succeeded ? styles.success : styles.error}`}
          data-localize="off"
        >
          {message}
        </p>
      ) : null}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          className="product-dialog"
          closeLabel={english ? "Close" : "ปิด"}
        >
          <DialogHeader>
            <DialogTitle data-localize="off">{label}</DialogTitle>
            <DialogDescription data-localize="off">
              {description}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              {english ? "Cancel" : "ยกเลิก"}
            </Button>
            <Button
              onClick={() => {
                setConfirming(false);
                form.current?.requestSubmit();
              }}
            >
              {english ? "Confirm" : "ยืนยัน"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
