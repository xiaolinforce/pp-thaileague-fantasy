"use client";

import { Pause, Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "./player-gallery.module.css";

export type PlayerPortrait = { src: string; alt: string };

const intervalMs = 2_000;

export function PlayerGallery({
  initialPortraits,
  pauseLabel,
  playLabel,
}: {
  initialPortraits: PlayerPortrait[];
  pauseLabel: string;
  playLabel: string;
}) {
  const gallery = useRef<HTMLDivElement>(null);
  const [portraits] = useState(initialPortraits);
  const [inView, setInView] = useState(false);
  const [canAnimate, setCanAnimate] = useState(false);
  const [paused, setPaused] = useState(false);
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
  const rotating = inView && canAnimate && !paused;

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

    image.src = nextSrc;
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
          unoptimized
        />
      )}
      {!currentFailed && (
        <Image
          key={current}
          src={portrait.src}
          alt={portrait.alt}
          className={previous === null ? styles.image : styles.incoming}
          fill
          unoptimized
          onError={() => setFailed((failed) => [...failed, current])}
        />
      )}
      {nextSrc && (
        <Button
          className={styles.control}
          size="icon-lg"
          variant="ghost"
          aria-label={paused ? playLabel : pauseLabel}
          title={paused ? playLabel : pauseLabel}
          onClick={() => setPaused((paused) => !paused)}
        >
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        </Button>
      )}
    </div>
  );
}
