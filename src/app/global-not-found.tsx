import Link from "next/link";
import { cookies } from "next/headers";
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
      <main className="grid min-h-svh place-items-center p-5">
        <section className="product-card grid w-full max-w-md justify-items-center gap-4 p-6 text-center">
          <p className="font-semibold text-[var(--orange-deep)]">
            PP Thai League Fantasy · 404
          </p>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p>
            {th
              ? "ลิงก์อาจไม่ถูกต้อง หรือหน้านี้อาจถูกย้ายแล้ว"
              : "The link may be incorrect or the page may have moved."}
          </p>
          <Link href="/" className="primary-button">
            {th ? "กลับหน้าหลัก" : "Back to home"}
          </Link>
        </section>
      </main>
    </RootDocument>
  );
}
