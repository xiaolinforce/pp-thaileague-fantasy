"use client";

import { useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { isNewsUrl } from "@/lib/news";
import { responsiveNewsImage } from "@/lib/responsive-news-image";
import styles from "./news.module.css";

type ImageProps = {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  fetchPriority?: "high";
  sizes?: string;
  fallback?: ReactNode;
  showLoading?: boolean;
};

function ExternalNewsImage({
  src,
  alt,
  className,
  eager,
  fetchPriority,
  sizes,
  fallback,
  showLoading,
}: ImageProps) {
  const [source, setSource] = useState<"responsive" | "original" | "failed">(
    "responsive",
  );
  const [display, setDisplay] = useState<"loading" | "loaded" | "cached">(
    "loading",
  );
  const responsive =
    source === "responsive" && sizes
      ? responsiveNewsImage(src, sizes)
      : undefined;
  if (source === "failed") return fallback ?? null;

  function handleError() {
    if (responsive) setDisplay("loading");
    setSource(responsive ? "original" : "failed");
  }

  const image = (
    // Optimized or CDN variants come from getImageProps or newsImageSrcSet;
    // the plain element keeps the original-file retry and skeleton state.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={source}
      ref={(element) => {
        if (!element?.complete) return;
        if (element.naturalWidth === 0) handleError();
        else if (showLoading) {
          setDisplay((current) => (current === "loading" ? "cached" : current));
        }
      }}
      sizes={responsive ? sizes : undefined}
      srcSet={responsive?.srcSet}
      src={responsive?.src ?? src}
      alt={alt}
      className={className}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={fetchPriority}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={
        showLoading
          ? () => {
              setDisplay((current) =>
                current === "loading" ? "loaded" : current,
              );
            }
          : undefined
      }
      onError={handleError}
    />
  );

  if (!showLoading) return image;

  const skeleton = display !== "cached" && (
    <Skeleton
      aria-hidden="true"
      className={`${styles.imageSkeleton} rounded-none motion-reduce:animate-none`}
    />
  );
  // An eager cover is usually the page's largest paint. It stays visible and
  // above its skeleton so it paints when downloaded, not after hydration.
  return (
    <div
      className={styles.imageFrame}
      data-image-state={display}
      data-eager={eager || undefined}
    >
      {eager && skeleton}
      {image}
      {!eager && skeleton}
    </div>
  );
}

export function NewsImage({
  src,
  fallback,
  allowLocalPreview,
  ...props
}: Omit<ImageProps, "src"> & {
  src: string | null;
  allowLocalPreview?: boolean;
}) {
  if (
    !src ||
    (!isNewsUrl(src, true) && !(allowLocalPreview && src.startsWith("blob:")))
  ) {
    return fallback ?? null;
  }

  return (
    <ExternalNewsImage key={src} src={src} fallback={fallback} {...props} />
  );
}
