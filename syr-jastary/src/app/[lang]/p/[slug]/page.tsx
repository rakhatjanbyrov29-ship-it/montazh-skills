import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlockRenderer } from "@/components/site/blocks";
import type { Block } from "@/lib/blocks";
import { getContacts, getPage } from "@/lib/data";
import { getDict, isLocale, pick } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/p/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const page = await getPage(slug);
  if (!page) return {};
  return {
    title: pick(page, "seo_title", lang) || pick(page, "title", lang),
    description: pick(page, "seo_description", lang) || undefined,
    alternates: { canonical: `/${lang}/p/${slug}` },
  };
}

export default async function BuilderPage({ params }: PageProps<"/[lang]/p/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const page = await getPage(slug);
  if (!page) notFound();
  const t = getDict(lang);
  const contacts = await getContacts();
  return (
    <div className="mx-auto max-w-[72rem] px-4 pt-16 sm:px-6 lg:px-10">
      <h1 className="mb-12 text-[clamp(2.2rem,5vw,4rem)] font-bold">{pick(page, "title", lang)}</h1>
      <BlockRenderer blocks={(page.blocks ?? []) as Block[]} lang={lang} t={t} contacts={contacts} formsEnabled={isSupabaseConfigured} />
    </div>
  );
}
