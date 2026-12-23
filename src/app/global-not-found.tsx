import { cookies } from "next/headers";
import { NotFoundState } from "@/components/fantasy/not-found-state";
import { RootDocument } from "@/components/fantasy/root-document";
import { getInitialInterfaceLanguage } from "@/lib/auth/preferences";

export default async function GlobalNotFound() {
  const language = getInitialInterfaceLanguage(
    (await cookies()).get("thai-fantasy-language")?.value,
  );
  const th = language === "th";
  const title = th ? "ไม่พบหน้านี้" : "Page not found";

  return (
    <RootDocument language={language}>
      <title>{title} · PP Thai League Fantasy</title>
      <main className="min-h-svh p-5">
        <NotFoundState
          title={title}
          description={
            th
              ? "ลิงก์อาจไม่ถูกต้อง หรือหน้านี้อาจถูกย้ายแล้ว"
              : "The link may be incorrect or the page may have moved."
          }
          action={{ href: "/", label: th ? "กลับหน้าหลัก" : "Back to home" }}
        />
      </main>
    </RootDocument>
  );
}
