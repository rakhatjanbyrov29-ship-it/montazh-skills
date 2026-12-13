import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventsCalendar } from "@/components/site/calendar";
import { Section } from "@/components/site/sections";
import { getEvents } from "@/lib/data";
import { getDict, isLocale } from "@/lib/i18n";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/events">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getDict(lang).events.title, alternates: { canonical: `/${lang}/events` } } : {};
}

export default async function EventsPage({ params }: PageProps<"/[lang]/events">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDict(lang);
  const events = await getEvents();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Qyzylorda", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return (
    <Section id="events" title={t.events.title} className="pt-16">
      <EventsCalendar lang={lang} t={t} events={events} today={today} />
    </Section>
  );
}
