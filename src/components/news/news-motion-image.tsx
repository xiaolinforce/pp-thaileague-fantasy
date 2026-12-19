"use client";

import {
  useCallback,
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
import { useNewsMotionGroup } from "./news-motion-group";
import styles from "./news.module.css";
import { useDataSaver } from "./use-data-saver";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
// Load and play motion once a quarter of the cover stays in view briefly.
const visibleRatio = 0.25;
const visibleDwellMs = 250;
// Listings buffer clips up to one screen below the viewport, about two cards
// on a phone, so motion is ready as the reader scrolls on.
const lookaheadMargin = "0px 0px 100% 0px";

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
};

function MotionPlayer({
  videoUrl,
  language,
  active = true,
  children,
}: Pick<NewsMotionImageProps, "language" | "active"> & {
  videoUrl: string;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const firstFrame = useRef<number | null>(null);
  const group = useNewsMotionGroup();
  const pauseGroup = group?.pause;
  const onGroupResume = group?.onResume;
  const queue = group?.queue;
  const listing = group !== null;
  const [inView, setInView] = useState(false);
  const [nearView, setNearView] = useState(false);
  const [coverReady, setCoverReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [clipLoaded, setClipLoaded] = useState(false);
  const dataSaver = useDataSaver();
  // Until the reader chooses, data saving holds a standalone image still.
  const [choice, setChoice] = useState<"play" | "pause" | null>(null);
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
  const userPaused = choice ? choice === "pause" : !group && dataSaver;
  const paused = userPaused || playBlocked;
  const visible = inView && pageVisible;
  const allowed = canPlay && visible && !paused && !group?.paused;
  const shouldPlay = allowed && coverReady;
  const shouldPreload =
    listing &&
    canPlay &&
    nearView &&
    pageVisible &&
    coverReady &&
    !paused &&
    !group.paused &&
    !dataSaver;

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    // Automatic motion waits for the page and its own cover, so a clip never
    // competes with the largest image for bandwidth. A reader's Play does not.
    function checkCover() {
      const cover = element?.querySelector("img");
      if (document.readyState === "complete" && (!cover || cover.complete)) {
        setCoverReady(true);
      }
    }
    checkCover();
    window.addEventListener("load", checkCover);
    // Image load and error events do not bubble; capture them from the frame.
    element.addEventListener("load", checkCover, true);
    element.addEventListener("error", checkCover, true);
    return () => {
      window.removeEventListener("load", checkCover);
      element.removeEventListener("load", checkCover, true);
      element.removeEventListener("error", checkCover, true);
    };
  }, []);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      const initialFrame = window.requestAnimationFrame(() => setInView(true));
      return () => window.cancelAnimationFrame(initialFrame);
    }
    let dwell: number | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(dwell);
        if (entry.isIntersecting && entry.intersectionRatio >= visibleRatio) {
          // Skip clips that only flash past during a fast scroll.
          dwell = window.setTimeout(() => setInView(true), visibleDwellMs);
        } else {
          setInView(false);
        }
      },
      { threshold: visibleRatio },
    );
    observer.observe(element);
    return () => {
      window.clearTimeout(dwell);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = frame.current;
    if (!listing || !element || typeof IntersectionObserver === "undefined")
      return;
    let dwell: number | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(dwell);
        if (entry.isIntersecting) {
          dwell = window.setTimeout(() => setNearView(true), visibleDwellMs);
        } else {
          setNearView(false);
        }
      },
      { rootMargin: lookaheadMargin },
    );
    observer.observe(element);
    return () => {
      window.clearTimeout(dwell);
      observer.disconnect();
    };
  }, [listing]);

  useEffect(() => {
    // Claim the connection before the cover is ready, so lookahead clips never
    // start ahead of a card the reader can already see.
    if (allowed && !clipLoaded) return queue?.claimVisible();
  }, [allowed, clipLoaded, queue]);

  useEffect(() => {
    if (!shouldPreload || clipLoaded) return;
    return queue?.requestPreload(() => {
      const element = video.current;
      if (!element || element.hasAttribute("src")) return;
      // Buffer the whole clip without playing it. React leaves the rendered
      // preload="none" alone, so the attribute only changes here.
      element.preload = "auto";
      element.src = videoUrl;
    });
  }, [clipLoaded, queue, shouldPreload, videoUrl]);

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

  const playVideo = useCallback(() => {
    const element = video.current;
    if (!element?.paused) return;
    if (!element.hasAttribute("src")) {
      element.src = videoUrl;
    }
    void element.play().catch((error: unknown) => {
      if (error instanceof DOMException) {
        if (error.name === "AbortError") return;
        if (error.name === "NotAllowedError") {
          if (pauseGroup) pauseGroup();
          else setPlayBlocked(true);
          return;
        }
      }
      setFailed(true);
    });
  }, [pauseGroup, videoUrl]);

  useEffect(() => {
    // Outside the listing lookahead, keep the video out of the network queue
    // until the image is in view.
    if (shouldPlay) playVideo();
    // Waiting for the cover never stops a clip the reader started with Play.
    else if (!allowed) video.current?.pause();
  }, [allowed, playVideo, shouldPlay]);

  useEffect(() => {
    if (canPlay && visible) return onGroupResume?.(playVideo);
  }, [canPlay, onGroupResume, playVideo, visible]);

  function togglePlayback() {
    const element = video.current;
    if (!element || !canPlay) return;
    if (!paused) {
      setChoice("pause");
      element.pause();
      return;
    }
    setChoice("play");
    setPlayBlocked(false);
    // Browsers that block autoplay need this call during the user activation.
    playVideo();
  }

  function noteLoaded(element: HTMLVideoElement) {
    // Idle alone can mean the browser has only deferred the clip. The last
    // fetch can also end before the first frame decodes, so both events check.
    if (
      element.networkState === HTMLMediaElement.NETWORK_IDLE &&
      element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      setClipLoaded(true);
    }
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
    <div className={styles.motionFrame} data-card={group !== null} ref={frame}>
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
        onSuspend={(event) => noteLoaded(event.currentTarget)}
        onCanPlayThrough={(event) => noteLoaded(event.currentTarget)}
        onError={() => setFailed(true)}
      />
      {canPlay && !group && (
        <Button
          type="button"
          variant="ghost"
          className={styles.motionButton}
          aria-label={action}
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
      >
        {cover}
      </MotionPlayer>
    );
  }

  return cover;
}
