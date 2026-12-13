import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/components/site/rich-text";
import { fmtDate } from "@/components/site/sections";
import { getNewsBySlug } from "@/lib/data";
import { getDict, isLocale, pick } from "@/lib/i18n";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/news/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const n = await getNewsBySlug(slug);
  if (!n) return {};
  return {
    title: pick(n, "title", lang),
    description: pick(n, "excerpt", lang) || undefined,
    openGraph: n.cover_url ? { images: [n.cover_url] } : undefined,
    alternates: { canonical: `/${lang}/news/${slug}` },
  };
}

export default async function NewsArticle({ params }: PageProps<"/[lang]/news/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const n = await getNewsBySlug(slug);
  if (!n) notFound();
  const t = getDict(lang);
  return (
    <article className="mx-auto max-w-3xl px-4 pt-16 sm:px-6">
      <Link href={`/${lang}/news`} className="text-sm text-syr-ink underline underline-offset-4">
        {t.news.all}
      </Link>
      <time dateTime={n.published_at ?? undefined} className="mt-8 block text-ink-soft">
        {fmtDate(n.published_at, lang)}
      </time>
      <h1 className="mt-2 text-[clamp(2rem,5vw,3.5rem)] font-bold">{pick(n, "title", lang)}</h1>
      {pick(n, "excerpt", lang) && <p className="mt-5 text-xl text-ink-soft">{pick(n, "excerpt", lang)}</p>}
      {n.cover_url && (
        <div className="relative mt-10 aspect-[16/10] overflow-hidden rounded-2xl bg-paper-2">
          <Image src={n.cover_url} alt="" fill sizes="(min-width:768px) 48rem, 100vw" className="object-cover" priority />
        </div>
      )}
      <RichText text={pick(n, "body", lang)} className="mt-10 text-lg leading-relaxed" />
    </article>
  );
}
