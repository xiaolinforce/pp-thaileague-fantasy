"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import { isNewsUrl } from "@/lib/news";
import { NewsImage } from "./news-image";
import styles from "./news.module.css";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(update: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

function getReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches;
}

function subscribeToVisibility(update: () => void) {
  document.addEventListener("visibilitychange", update);
  return () => document.removeEventListener("visibilitychange", update);
}

function getPageVisible() {
  return !document.hidden;
}

function initialSnapshot() {
  return false;
}

type NewsMotionImageProps = Omit<
  ComponentProps<typeof NewsImage>,
  "showLoading" | "allowLocalPreview"
> & {
  videoUrl: string | null;
  language: InterfaceLanguage;
  preview?: boolean;
  active?: boolean;
  cardTitle?: string;
};

function MotionPlayer({
  videoUrl,
  language,
  active = true,
  cardTitle,
  children,
}: Pick<NewsMotionImageProps, "language" | "active" | "cardTitle"> & {
  videoUrl: string;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const firstFrame = useRef<number | null>(null);
  const [inView, setInView] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [playBlocked, setPlayBlocked] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeToMotion,
    getReducedMotion,
    initialSnapshot,
  );
  const pageVisible = useSyncExternalStore(
    subscribeToVisibility,
    getPageVisible,
    initialSnapshot,
  );
  const canPlay = active && !failed && !reducedMotion;
  const paused = userPaused || playBlocked;
  const shouldPlay = canPlay && inView && pageVisible && !paused;

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      const initialFrame = window.requestAnimationFrame(() => setInView(true));
      return () => window.cancelAnimationFrame(initialFrame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    return () => {
      if (firstFrame.current !== null) {
        element.cancelVideoFrameCallback(firstFrame.current);
        firstFrame.current = null;
      }
    };
  }, []);

  function handlePlayError(error: unknown) {
    if (error instanceof DOMException) {
      if (error.name === "AbortError") return;
      if (error.name === "NotAllowedError") {
        setPlayBlocked(true);
        return;
      }
    }
    setFailed(true);
  }

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!shouldPlay) {
      element.pause();
      return;
    }
    // Keep the video out of the network queue until the image is in view.
    if (!element.hasAttribute("src")) {
      element.src = videoUrl;
    }
    if (element.paused) void element.play().catch(handlePlayError);
  }, [shouldPlay, videoUrl]);

  function togglePlayback() {
    const element = video.current;
    if (!element || !canPlay) return;
    if (!paused) {
      setUserPaused(true);
      element.pause();
      return;
    }
    setUserPaused(false);
    setPlayBlocked(false);
    if (!element.hasAttribute("src")) element.src = videoUrl;
    // Browsers that block autoplay need this call during the user activation.
    void element.play().catch(handlePlayError);
  }

  function revealVideo(element: HTMLVideoElement) {
    if (frameReady || firstFrame.current !== null) return;
    if (typeof element.requestVideoFrameCallback === "function") {
      firstFrame.current = element.requestVideoFrameCallback(() => {
        firstFrame.current = null;
        setFrameReady(true);
      });
    } else {
      setFrameReady(true);
    }
  }

  const thai = language === "th";
  const action = paused
    ? thai
      ? "เล่นภาพเคลื่อนไหว"
      : "Play moving image"
    : thai
      ? "หยุดภาพเคลื่อนไหว"
      : "Pause moving image";

  return (
    <div
      className={styles.motionFrame}
      data-card={cardTitle !== undefined}
      ref={frame}
    >
      {children}
      {/* Motion adds no content beyond the still image. */}
      <video
        ref={video}
        className={styles.motionVideo}
        data-frame-ready={frameReady && canPlay}
        preload="none"
        muted
        loop
        playsInline
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={(event) => revealVideo(event.currentTarget)}
        onError={() => setFailed(true)}
      />
      {canPlay && (
        <Button
          type="button"
          variant="ghost"
          className={styles.motionButton}
          aria-label={cardTitle ? `${action} · ${cardTitle}` : action}
          onClick={togglePlayback}
        />
      )}
    </div>
  );
}

export function NewsMotionImage({
  videoUrl,
  language,
  preview,
  active,
  cardTitle,
  className = styles.articleImage,
  eager = true,
  ...imageProps
}: NewsMotionImageProps) {
  const cover = (
    <NewsImage
      {...imageProps}
      className={className}
      showLoading
      allowLocalPreview={preview}
      eager={eager}
    />
  );
  if (
    imageProps.src &&
    videoUrl &&
    (isNewsUrl(videoUrl, true) || (preview && videoUrl.startsWith("blob:")))
  ) {
    return (
      <MotionPlayer
        key={videoUrl}
        videoUrl={videoUrl}
        language={language}
        active={active}
        cardTitle={cardTitle}
      >
        {cover}
      </MotionPlayer>
    );
  }

  return cover;
}
