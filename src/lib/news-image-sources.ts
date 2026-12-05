const wikimediaWidths = [330, 500, 960, 1280];
const photoWidths = [330, 500, 750, 960, 1280];

export function newsImageSrcSet(src: string): string | undefined {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password)
    return undefined;

  if (url.hostname === "upload.wikimedia.org" && !url.search) {
    const file = url.pathname.match(
      /^\/wikipedia\/commons\/([\da-f]\/[\da-f]{2}\/([^/]+\.(?:jpe?g|png|webp)))$/i,
    );
    if (!file) return undefined;
    const [, path, name] = file;
    const thumbnail = `${url.origin}/wikipedia/commons/thumb/${path}`;
    return wikimediaWidths
      .map((width) => `${thumbnail}/${width}px-${name} ${width}w`)
      .join(", ");
  }

  const isPexels =
    url.hostname === "images.pexels.com" &&
    /^\/photos\/\d+\/[^/]+\.(?:jpe?g|png|webp)$/i.test(url.pathname);
  const isUnsplash =
    url.hostname === "images.unsplash.com" &&
    /^\/photo-[\w-]+$/.test(url.pathname);
  if (!isPexels && !isUnsplash) return undefined;

  // Supply each candidate's actual pixel width instead of scaling it by DPR twice.
  url.searchParams.delete("dpr");
  url.searchParams.delete("h");
  url.hash = "";
  if (isUnsplash) {
    url.searchParams.delete("fm");
    url.searchParams.set("auto", "format");
  } else {
    url.searchParams.set("auto", "compress");
  }
  return photoWidths
    .map((width) => {
      url.searchParams.set("w", String(width));
      return `${url.href} ${width}w`;
    })
    .join(", ");
}
