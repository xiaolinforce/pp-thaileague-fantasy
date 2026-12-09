"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Shared header for reading and account pages: an icon tile, the page title,
 * and one sentence that states the page's purpose.
 */
export function PageHero({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <header className="page-hero">
      <span className="page-hero-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="page-hero-copy">
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
    </header>
  );
}

/**
 * Tracks the document section currently being read. A section becomes active
 * once its top passes the upper 30% of the viewport; the last section wins
 * when the page is scrolled to the bottom. Capturing scroll covers both window
 * scrolling and the shell's scrollable main canvas.
 */
export function useActiveSection(ids: readonly string[]) {
  const [activeId, setActiveId] = useState(ids[0] ?? "");
  const key = ids.join("|");

  useEffect(() => {
    const sectionIds = key ? key.split("|") : [];
    if (!sectionIds.length) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const threshold = window.innerHeight * 0.3;
      const scroller = document.scrollingElement;
      const atBottom =
        scroller &&
        scroller.scrollHeight > scroller.clientHeight &&
        Math.ceil(scroller.scrollTop + scroller.clientHeight) >=
          scroller.scrollHeight - 2;
      let current = sectionIds[0];
      for (const id of sectionIds) {
        const element = document.getElementById(id);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= threshold) current = id;
      }
      if (atBottom) current = sectionIds[sectionIds.length - 1];
      setActiveId(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    document.addEventListener("scroll", schedule, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, [key]);

  return activeId;
}

/** Contents list for long documents with the section in view highlighted. */
export function DocumentToc({
  className,
  label,
  heading,
  items,
}: {
  className: string;
  label: string;
  heading: string;
  items: readonly { id: string; label: ReactNode }[];
}) {
  const activeId = useActiveSection(items.map((item) => item.id));

  return (
    <nav
      className={`product-card document-toc ${className}`}
      aria-label={label}
    >
      <p className="document-toc-heading" aria-hidden="true">
        {heading}
      </p>
      <div>
        {items.map((item) => (
          <a
            href={`#${item.id}`}
            key={item.id}
            aria-current={item.id === activeId ? "location" : undefined}
          >
            {item.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
