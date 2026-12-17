"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./player-gallery.module.css";

export type PlayerPortrait = { src: string; alt: string };

const intervalMs = 1_000;
// Full width until the two-column home layout at 80rem.
const portraitSizes = "(width < 80rem) 100vw, 40vw";

export function PlayerGallery({
  initialPortraits,
}: {
  initialPortraits: PlayerPortrait[];
}) {
  const gallery = useRef<HTMLDivElement>(null);
  const [portraits] = useState(initialPortraits);
  const [inView, setInView] = useState(false);
  const [canAnimate, setCanAnimate] = useState(false);
  const [failed, setFailed] = useState<number[]>([]);
  const [{ current, previous }, setFrame] = useState<{
    current: number;
    previous: number | null;
  }>({ current: 0, previous: null });

  useEffect(() => {
    const element = gallery.current;
    if (!element) return;

    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setCanAnimate(!motion.matches && !document.hidden);
    update();
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const currentFailed = failed.includes(current);
  const next = portraits.findIndex((_, index) => {
    const candidate = (current + 1 + index) % portraits.length;
    return candidate !== current && !failed.includes(candidate);
  });
  const nextIndex = next === -1 ? -1 : (current + 1 + next) % portraits.length;
  const nextSrc = portraits[nextIndex]?.src;
  const rotating = inView && canAnimate;

  useEffect(() => {
    if (!nextSrc || (!rotating && !currentFailed)) return;

    const image = new window.Image();
    let ready = false;
    let elapsed = currentFailed;
    let cancelled = false;
    const advance = () => {
      if (ready && elapsed && !cancelled) {
        setFrame({
          current: nextIndex,
          previous: currentFailed ? null : current,
        });
      }
    };
    const timer = window.setTimeout(() => {
      elapsed = true;
      advance();
    }, intervalMs);

    // Preload the same optimized candidate the next <Image> will choose.
    const { props: optimized } = getImageProps({
      src: nextSrc,
      alt: "",
      fill: true,
      sizes: portraitSizes,
    });
    if (optimized.srcSet) image.srcset = optimized.srcSet;
    if (optimized.sizes) image.sizes = optimized.sizes;
    image.src = optimized.src;
    void image.decode().then(
      () => {
        ready = true;
        advance();
      },
      () => {
        if (!cancelled) setFailed((failed) => [...failed, nextIndex]);
      },
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [current, currentFailed, nextIndex, nextSrc, rotating]);

  const portrait = portraits[current];
  if (!portrait || (currentFailed && !nextSrc)) return null;

  return (
    <div className={styles.gallery} ref={gallery}>
      {previous !== null && (
        <Image
          key={previous}
          src={portraits[previous].src}
          alt=""
          aria-hidden="true"
          className={styles.image}
          fill
          sizes={portraitSizes}
        />
      )}
      {!currentFailed && (
        <Image
          key={current}
          src={portrait.src}
          alt={portrait.alt}
          className={previous === null ? styles.image : styles.incoming}
          fill
          sizes={portraitSizes}
          onError={() => setFailed((failed) => [...failed, current])}
        />
      )}
    </div>
  );
}
