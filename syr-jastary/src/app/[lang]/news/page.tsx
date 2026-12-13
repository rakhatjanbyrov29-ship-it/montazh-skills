import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsGrid, Section } from "@/components/site/sections";
import { getNews } from "@/lib/data";
import { getDict, isLocale } from "@/lib/i18n";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/news">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getDict(lang).news.title, alternates: { canonical: `/${lang}/news` } } : {};
}

export default async function NewsPage({ params }: PageProps<"/[lang]/news">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDict(lang);
  const news = await getNews();
  return (
    <Section id="news" title={t.news.title} className="pt-16">
      <NewsGrid lang={lang} t={t} items={news} />
    </Section>
  );
}
