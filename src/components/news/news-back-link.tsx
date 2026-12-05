"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, type ReactNode } from "react";
import { hasNewsFeedOrigin, markNewsArticle } from "./news-feed-history";

export function NewsBackLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  const router = useRouter();

  useLayoutEffect(() => markNewsArticle(href), [href]);

  return (
    <Link
      href={href}
      className={className}
      onNavigate={(event) => {
        if (!hasNewsFeedOrigin(href)) return;
        event.preventDefault();
        router.back();
      }}
    >
      {children}
    </Link>
  );
}
