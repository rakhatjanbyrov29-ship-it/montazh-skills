import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/components/site/rich-text";
import { EmptyState, fmtDate, Section } from "@/components/site/sections";
import { getOpportunities, getOpportunityCards } from "@/lib/data";
import { getDict, isLocale, locales, opportunityCategories, pick, type OpportunityCategory } from "@/lib/i18n";

export const revalidate = 60;

export function generateStaticParams() {
  return locales.flatMap((lang) => opportunityCategories.map((category) => ({ lang, category })));
}

function isCategory(c: string): c is OpportunityCategory {
  return (opportunityCategories as readonly string[]).includes(c);
}

export async function generateMetadata({ params }: PageProps<"/[lang]/opportunities/[category]">): Promise<Metadata> {
  const { lang, category } = await params;
  return isLocale(lang) && isCategory(category) ? { title: (await getOpportunityCards(lang))[category].title } : {};
}

export default async function OpportunityCategoryPage({ params }: PageProps<"/[lang]/opportunities/[category]">) {
  const { lang, category } = await params;
  if (!isLocale(lang) || !isCategory(category)) notFound();
  const t = getDict(lang);
  const [all, cards] = await Promise.all([getOpportunities(), getOpportunityCards(lang)]);
  const items = all.filter((o) => o.category === category);
  return (
    <Section
      id="opportunities"
      title={cards[category].title}
      className="pt-16"
      action={
        <Link href={`/${lang}#opportunities`} className="glass-button rounded-full px-5 py-2.5 font-medium hover:bg-white/55 dark:hover:bg-white/10">
          {t.opportunities.title}
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState>{t.opportunities.soon}</EmptyState>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((o) => (
            <li key={o.id} className="grid gap-3 py-8 md:grid-cols-[1fr_2fr] md:gap-10">
              <div>
                <h2 className="text-2xl font-semibold">{pick(o, "title", lang)}</h2>
                {o.deadline && <p className="mt-2 text-sm text-ink-soft">{fmtDate(o.deadline, lang)}</p>}
              </div>
              <div>
                <RichText text={pick(o, "body", lang)} className="text-ink-soft" />
                {o.link_url && (
                  <a href={o.link_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block font-medium text-syr-ink underline underline-offset-4">
                    {o.link_url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
