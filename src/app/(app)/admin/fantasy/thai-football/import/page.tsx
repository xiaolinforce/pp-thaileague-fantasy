import { ChevronLeft } from "lucide-react";
import { TranslationNamespace } from "@/components/fantasy/i18n";
import { requireAdmin } from "@/lib/auth/context";
import { isThaiFootballMonth } from "@/lib/thai-football-month";
import styles from "../../admin.module.css";
import { AdminHeading, AdminName } from "../../components";
import { GuardedLink } from "../guarded-link";
import { ThaiFootballImport } from "./client";
import { importTranslations } from "./copy";

export default async function AdminThaiFootballImport({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const { month } = await searchParams;
  const backUrl = isThaiFootballMonth(month)
    ? `/admin/fantasy/thai-football?month=${month}`
    : "/admin/fantasy/thai-football";

  return (
    <TranslationNamespace dictionary={importTranslations}>
      <AdminHeading
        title="นำเข้าแมตช์หลายรายการ"
        description="วาง JSON หรือเลือกไฟล์ แล้วตรวจสอบรายการก่อนบันทึก"
      >
        <GuardedLink className={styles.backLink} href={backUrl}>
          <ChevronLeft width={16} height={16} aria-hidden="true" />
          <AdminName
            th="กลับไปจัดการโปรแกรมบอลไทย"
            en="Back to Thai football fixtures"
          />
        </GuardedLink>
      </AdminHeading>
      <ThaiFootballImport />
    </TranslationNamespace>
  );
}
