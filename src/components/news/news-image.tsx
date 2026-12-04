"use client";

import { useState, type ReactNode } from "react";
import { isNewsUrl } from "@/lib/news";
import styles from "./news.module.css";

type ImageProps = {
  src: string;
  alt: string;
  className?: string;
  caption?: string;
  eager?: boolean;
  fallback?: ReactNode;
};

function ExternalNewsImage({
  src,
  alt,
  className,
  caption,
  eager,
  fallback,
}: ImageProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback ?? null;

  const image = (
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

  return caption ? (
    <figure className={styles.figure}>
      {image}
      <figcaption>{caption}</figcaption>
    </figure>
  ) : (
    image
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
