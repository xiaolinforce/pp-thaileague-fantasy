import type { MetadataRoute } from "next";
import { getPublishedNewsPaths } from "@/data/news";
import { isPreview, PUBLIC_PATHS, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isPreview) return [];
  const news = await getPublishedNewsPaths();
  return [
    ...PUBLIC_PATHS.map((path) => ({ url: new URL(path, SITE_URL).href })),
    ...news.map(({ slug, updatedAt }) => ({
      url: new URL(`/news/${slug}`, SITE_URL).href,
      lastModified: updatedAt,
    })),
  ];
}
