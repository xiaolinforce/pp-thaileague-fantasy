"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AppShell } from "@/components/fantasy/app-shell";

export function CompetitionLoading({
  label = "กำลังโหลดข้อมูล",
}: {
  label?: string;
} = {}) {
  return (
    <AppShell>
      <main
        id="main-content"
        className="content product-content competition-state"
        aria-label={label}
        aria-busy="true"
        aria-live="polite"
      >
        <span className="sr-only">{label}…</span>
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="competition-skeleton-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton className="h-32 rounded-2xl" key={item} />
          ))}
        </div>
      </main>
    </AppShell>
  );
}

export function CompetitionError({
  reset,
  title = "โหลดข้อมูลการแข่งขันไม่สำเร็จ",
  description = "ลองโหลดข้อมูลอีกครั้ง หากยังไม่ได้ กรุณาติดต่อทีมงาน",
}: {
  reset: () => void;
  title?: string;
  description?: string;
}) {
  return (
    <AppShell>
      <main
        id="main-content"
        className="competition-state error-state"
        role="alert"
      >
        <span aria-hidden="true">
          <AlertTriangle />
        </span>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button className="primary-button" onClick={reset}>
            <RefreshCw size={16} aria-hidden="true" /> ลองอีกครั้ง
          </Button>
          <Link href="/help" className="secondary-button">
            ช่วยเหลือ
          </Link>
        </div>
      </main>
    </AppShell>
  );
}
