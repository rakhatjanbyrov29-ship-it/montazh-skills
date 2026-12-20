import Link from "next/link";
import { notFound } from "next/navigation";
import { EventsCalendar } from "@/components/site/calendar";
import { Hero } from "@/components/site/hero";
import { Prides } from "@/components/site/prides";
import { RegionMap } from "@/components/site/region-map";
import {
  About,
  ContactsSection,
  Departments,
  Leadership,
  MediaGallery,
  NewsGrid,
  Opportunities,
  ProjectsList,
  Section,
  Stats,
} from "@/components/site/sections";
import { SyrAi } from "@/components/site/syr-ai";
import {
  getAbout,
  getContacts,
  getDistricts,
  getEvents,
  getHeroImage,
  getLeaders,
  getMedia,
  getNewsFeed,
  getOpportunities,
  getOpportunityCards,
  getPrides,
  getProjects,
  getStats,
  isAiEnabled,
} from "@/lib/data";
import { getDict, isLocale } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const revalidate = 60;

function todayInQyzylorda() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Qyzylorda", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDict(lang);

  const [hero, about, leaders, opportunities, news, projects, events, prides, districts, media, stats, contacts, aiOn, opportunityCards] = await Promise.all([
    getHeroImage(),
    getAbout(),
    getLeaders(),
    getOpportunities(),
    getNewsFeed(lang, 5),
    getProjects(),
    getEvents(),
    getPrides(),
    getDistricts(),
    getMedia(),
    getStats(),
    getContacts(),
    isAiEnabled(),
    getOpportunityCards(lang),
  ]);

  return (
    <>
      <Hero lang={lang} t={t} image={hero} />
      <About t={t} text={about[lang]} />
      <Leadership lang={lang} t={t} head={leaders.head} formsEnabled={isSupabaseConfigured} />
      <Departments lang={lang} t={t} people={leaders.departments} />
      <Opportunities lang={lang} t={t} items={opportunities} cards={opportunityCards} />

      <Section
        id="news"
        title={t.news.title}
        action={
          news.length > 0 ? (
            <Link href={`/${lang}/news`} className="glass-button rounded-full px-5 py-2.5 font-medium hover:bg-white/55 dark:hover:bg-white/10">
              {t.news.all}
            </Link>
          ) : undefined
        }
      >
        <NewsGrid lang={lang} t={t} items={news} />
      </Section>

      <Section id="projects" title={t.projects.title}>
        <ProjectsList lang={lang} t={t} items={projects} />
      </Section>

      <Section id="events" title={t.events.title}>
        <EventsCalendar lang={lang} t={t} events={events} today={todayInQyzylorda()} />
      </Section>

      <Section id="prides" title={t.prides.title}>
        <Prides lang={lang} t={t} items={prides} />
      </Section>

      <Section id="territories" title={t.map.title} lead={t.map.lead}>
        <RegionMap lang={lang} t={t} districts={districts} />
      </Section>

      <Section id="media" title={t.media.title}>
        <MediaGallery lang={lang} t={t} items={media} />
      </Section>

      <Stats lang={lang} t={t} items={stats} />

      <section id="syr-ai" aria-labelledby="ai-title" className="mx-auto max-w-[88rem] px-4 pt-24 sm:px-6 lg:px-10">
        <SyrAi lang={lang} t={t} enabled={aiOn} />
      </section>

      <ContactsSection lang={lang} t={t} contacts={contacts} formsEnabled={isSupabaseConfigured} />
    </>
  );
}
