"use client";

import { useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { isNewsUrl } from "@/lib/news";
import { newsImageSrcSet } from "@/lib/news-image-sources";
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
  const srcSet =
    source === "responsive" && sizes ? newsImageSrcSet(src) : undefined;
  if (source === "failed") return fallback ?? null;

  function handleError() {
    if (srcSet) setDisplay("loading");
    setSource(srcSet ? "original" : "failed");
  }

  const image = (
    // The browser requests the publisher's original or responsive variants.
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
      sizes={srcSet ? sizes : undefined}
      srcSet={srcSet}
      src={src}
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

  return (
    <div className={styles.imageFrame} data-image-state={display}>
      {image}
      {display !== "cached" && (
        <Skeleton
          aria-hidden="true"
          className={`${styles.imageSkeleton} rounded-none motion-reduce:animate-none`}
        />
      )}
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
