"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { LinkPendingHint } from "../components";

/** In-page links that respect the editor's unsaved-changes guard. */
export function GuardedLink({
  href,
  children,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { requestNavigation } = useNavigationBlocker();
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) requestNavigation(event, href);
      }}
    >
      {children}
      <LinkPendingHint />
    </Link>
  );
}
