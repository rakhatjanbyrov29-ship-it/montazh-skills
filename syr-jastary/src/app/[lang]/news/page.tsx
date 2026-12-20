import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewsFilterBar, NewsGrid, Section } from "@/components/site/sections";
import { getNewsFeed } from "@/lib/data";
import { getDict, isLocale } from "@/lib/i18n";
import { parseNewsFilters } from "@/lib/news-filters";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/news">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getDict(lang).news.title, alternates: { canonical: `/${lang}/news` } } : {};
}

export default async function NewsPage({ params, searchParams }: PageProps<"/[lang]/news">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDict(lang);
  const filters = parseNewsFilters(await searchParams);
  const filtered = Boolean(filters.region || filters.category || filters.lang);
  const news = await getNewsFeed(lang, 60, filters);
  return (
    <Section id="news" title={t.news.title} className="pt-16">
      <NewsFilterBar lang={lang} t={t} filters={filters} />
      <NewsGrid
        lang={lang}
        t={t}
        items={news}
        emptyText={
          filtered ? (
            <>
              {t.news.emptyFiltered}{" "}
              <Link href={`/${lang}/news#news`} className="font-medium underline">
                {t.news.resetFilters}
              </Link>
            </>
          ) : undefined
        }
      />
    </Section>
  );
}
