"use client";

import { useState, type ReactNode } from "react";
import { isNewsUrl } from "@/lib/news";
import { newsImageSrcSet } from "@/lib/news-image-sources";

type ImageProps = {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  fetchPriority?: "high";
  sizes?: string;
  fallback?: ReactNode;
};

function ExternalNewsImage({
  src,
  alt,
  className,
  eager,
  fetchPriority,
  sizes,
  fallback,
}: ImageProps) {
  const [source, setSource] = useState<"responsive" | "original" | "failed">(
    "responsive",
  );
  const srcSet =
    source === "responsive" && sizes ? newsImageSrcSet(src) : undefined;
  if (source === "failed") return fallback ?? null;

  function handleError() {
    setSource(srcSet ? "original" : "failed");
  }

  return (
    // The browser requests the publisher's original or responsive variants.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={source}
      ref={(element) => {
        if (element?.complete && element.naturalWidth === 0) handleError();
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
      onError={handleError}
    />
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
