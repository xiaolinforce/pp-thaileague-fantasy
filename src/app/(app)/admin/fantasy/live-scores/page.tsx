import { getLiveScoreSettings } from "@/data/live-score-settings";
import { requireAdmin } from "@/lib/auth/context";
import { AdminHeading } from "../components";
import { LiveScoreSettingsForm } from "./form";

export default async function AdminLiveScores() {
  await requireAdmin();
  const settings = await getLiveScoreSettings();
  return (
    <>
      <AdminHeading
        title="แหล่งสกอร์สด"
        description="หน้าโปรแกรมไทยลีกและโปรแกรมบอลไทยจะลองใช้แหล่งที่เปิดไว้จากบนลงล่าง การตั้งค่ามีผลเมื่อโหลดหน้าโปรแกรมใหม่"
      />
      <LiveScoreSettingsForm initial={settings} />
    </>
  );
}
