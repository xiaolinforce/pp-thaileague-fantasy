import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getLiveScoreSettings } from "@/data/live-score-settings";
import { requireAdmin } from "@/lib/auth/context";
import { AdminHeading, AdminName } from "../components";
import { LiveScoreSettingsForm } from "./form";
import { aliasCopy, teamAliasesPath } from "./teams/copy";

export default async function AdminLiveScores() {
  await requireAdmin();
  const settings = await getLiveScoreSettings();
  return (
    <>
      <AdminHeading
        title="แหล่งสกอร์สด"
        description="หน้าโปรแกรมไทยลีกและโปรแกรมบอลไทยจะลองใช้แหล่งที่เปิดไว้จากบนลงล่าง การตั้งค่ามีผลเมื่อโหลดหน้าโปรแกรมใหม่"
      >
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={teamAliasesPath} prefetch={false} />}
        >
          <AdminName th={aliasCopy.th.manage} en={aliasCopy.en.manage} />
        </Button>
      </AdminHeading>
      <LiveScoreSettingsForm initial={settings} />
    </>
  );
}
