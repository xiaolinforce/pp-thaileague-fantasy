import Link from "next/link";

import { AppShell } from "@/components/fantasy/app-shell";
import {
  recordDeadlineUnsubscribe,
  unsubscribeUserFromToken,
} from "@/lib/email/deadline-unsubscribe";
import { UnsubscribeForm } from "./unsubscribe-form";

type SearchParams = Promise<{ token?: string | string[] }>;

export default async function DeadlineUnsubscribePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { token } = await searchParams;
  const valid =
    typeof token === "string" &&
    token.length <= 2048 &&
    Boolean(unsubscribeUserFromToken(token));

  async function unsubscribe(): Promise<"invalid" | "done"> {
    "use server";
    if (typeof token !== "string" || token.length > 2048) return "invalid";
    const userId = unsubscribeUserFromToken(token);
    if (!userId) return "invalid";
    return (await recordDeadlineUnsubscribe(userId)) ? "done" : "invalid";
  }

  return (
    <AppShell localizeContent={false}>
      <main id="main-content" className="content product-content account-page">
        <section className="product-card account-task-card mx-auto my-8 grid max-w-[560px] gap-5 tablet:my-16">
          <header>
            <h1 lang="th" className="text-xl font-bold">
              ยกเลิกอีเมลเตือนจัดทีม
            </h1>
            <p lang="en" className="text-muted-foreground">
              Unsubscribe from lineup reminders
            </p>
          </header>
          <UnsubscribeForm
            key={valid ? token : "invalid"}
            unsubscribe={valid ? unsubscribe : null}
          />
          <Link
            href="/team"
            className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-(--orange-deep) underline"
          >
            <span lang="th">กลับไปหน้าจัดทีม</span> /{" "}
            <span lang="en">Back to team</span>
          </Link>
        </section>
      </main>
    </AppShell>
  );
}
