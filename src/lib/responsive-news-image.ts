import { getImageProps } from "next/image";
import { managedNewsImagePath } from "./media/news-image-path";
import { newsImageSrcSet } from "./news-image-sources";

export type ResponsiveNewsImage = { src: string; srcSet: string };

/**
 * Uploads in the app's Blob store use the Next.js image optimizer, which only
 * allows that store; recognized photo CDNs use their own resized variants.
 */
export function responsiveNewsImage(
  src: string,
  sizes: string,
  storeId = process.env.NEWS_MEDIA_STORE_ID,
): ResponsiveNewsImage | undefined {
  if (
    storeId &&
    /^https:\/\/[^?#]+$/.test(src) &&
    managedNewsImagePath(src, storeId)
  ) {
    try {
      // Uploads are at most 1600 px; CSS sets the rendered frame.
      const { props } = getImageProps({
        src,
        alt: "",
        width: 1600,
        height: 900,
        sizes,
      });
      if (props.srcSet) return { src: props.src, srcSet: props.srcSet };
    } catch {
      // Development rejects hosts missing from remotePatterns; load the original.
    }
    return undefined;
  }
  const srcSet = newsImageSrcSet(src);
  return srcSet ? { src, srcSet } : undefined;
}
