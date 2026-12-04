"use client";

import { useState } from "react";
import { isNewsUrl } from "@/lib/news";
import styles from "./news.module.css";

type ImageProps = {
  src: string;
  alt: string;
  className?: string;
  caption?: string;
  eager?: boolean;
};

function ExternalNewsImage({
  src,
  alt,
  className,
  caption,
  eager,
}: ImageProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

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
  ...props
}: Omit<ImageProps, "src"> & { src: string | null }) {
  return src && isNewsUrl(src, true) ? (
    <ExternalNewsImage key={src} src={src} {...props} />
  ) : null;
}
