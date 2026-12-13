import type { MetadataRoute } from "next";
import { getNews } from "@/lib/data";
import { locales } from "@/lib/i18n";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const news = await getNews();
  return locales.flatMap((l) => [
    { url: `${site}/${l}`, changeFrequency: "weekly" as const, priority: 1 },
    { url: `${site}/${l}/news`, changeFrequency: "daily" as const },
    { url: `${site}/${l}/events`, changeFrequency: "daily" as const },
    ...news.map((n) => ({ url: `${site}/${l}/news/${n.slug}`, lastModified: n.published_at ?? undefined })),
  ]);
}
