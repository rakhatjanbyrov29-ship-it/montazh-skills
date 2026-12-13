import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RegistrationForm } from "@/components/site/forms";
import { RichText } from "@/components/site/rich-text";
import { getEventById } from "@/lib/data";
import { getDict, isLocale, pick } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/events/[id]">): Promise<Metadata> {
  const { lang, id } = await params;
  if (!isLocale(lang)) return {};
  const e = await getEventById(id);
  return e ? { title: pick(e, "title", lang) } : {};
}

export default async function EventPage({ params }: PageProps<"/[lang]/events/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const e = await getEventById(id);
  if (!e) notFound();
  const t = getDict(lang);
  const fmt = new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "kk-KZ", { timeZone: "Asia/Qyzylorda", dateStyle: "long", timeStyle: "short" });
  const ended = new Date(e.ends_at ?? e.starts_at) < new Date();
  return (
    <article className="mx-auto grid max-w-[88rem] gap-12 px-4 pt-16 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:px-10">
      <div>
        <Link href={`/${lang}/events`} className="text-sm text-syr-ink underline underline-offset-4">
          {t.events.title}
        </Link>
        <h1 className="mt-6 text-[clamp(2rem,5vw,3.5rem)] font-bold">{pick(e, "title", lang)}</h1>
        <p className="mt-4 text-lg font-medium text-syr-ink">
          <time dateTime={e.starts_at}>{fmt.format(new Date(e.starts_at))}</time>
        </p>
        {pick(e, "place", lang) && (
          <p className="mt-1 text-ink-soft">
            {t.events.place}: {pick(e, "place", lang)}
          </p>
        )}
        {e.cover_url && (
          <div className="relative mt-8 aspect-[16/10] overflow-hidden rounded-2xl bg-paper-2">
            <Image src={e.cover_url} alt="" fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
          </div>
        )}
        <RichText text={pick(e, "description", lang)} className="mt-8 text-lg leading-relaxed" />
      </div>
      <aside className="self-start rounded-3xl bg-card p-6 ring-1 ring-line sm:p-10 lg:sticky lg:top-24">
        <h2 className="mb-6 text-2xl font-semibold">{t.form.registerTitle}</h2>
        {e.registration_open && !ended ? (
          <RegistrationForm eventId={e.id} t={t} enabled={isSupabaseConfigured} />
        ) : (
          <p className="text-ink-soft">{t.events.registrationClosed}</p>
        )}
      </aside>
    </article>
  );
}
