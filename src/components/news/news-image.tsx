"use client";

import { useState, type ReactNode } from "react";
import { isNewsUrl } from "@/lib/news";

type ImageProps = {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  fallback?: ReactNode;
};

function ExternalNewsImage({
  src,
  alt,
  className,
  eager,
  fallback,
}: ImageProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback ?? null;

  return (
    // The publisher hosts the image. The browser requests that URL directly.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={(element) => {
        if (element?.complete && element.naturalWidth === 0) setFailed(true);
      }}
      src={src}
      alt={alt}
      className={className}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function NewsImage({
  src,
  fallback,
  ...props
}: Omit<ImageProps, "src"> & { src: string | null }) {
  if (!src || !isNewsUrl(src, true)) return fallback ?? null;

  return (
    <ExternalNewsImage key={src} src={src} fallback={fallback} {...props} />
  );
}
