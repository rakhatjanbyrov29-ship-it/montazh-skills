import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Leader } from "@/content/org";
import type { Contacts, MediaItem, NewsItem, OpportunityItem, ProjectItem, StatItem } from "@/lib/data";
import { opportunityCategories, pick, type Dict, type Locale, type OpportunityCategory } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ApplicationForm, HeadAppealDialog } from "./forms";

export function Section({
  id,
  title,
  lead,
  children,
  className,
  action,
}: {
  id: string;
  title: string;
  lead?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("mx-auto max-w-[88rem] px-4 pt-24 sm:px-6 lg:px-10", className)}>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id={`${id}-title`} className="text-[clamp(2rem,4.4vw,3.5rem)] font-bold">
            {title}
          </h2>
          {lead && <p className="mt-3 max-w-2xl text-lg text-ink-soft">{lead}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line p-8 text-ink-soft">{children}</p>;
}

/* ---------------- Орталық туралы ---------------- */
export function About({ t, text }: { t: Dict; text: string }) {
  return (
    <section id="about" aria-labelledby="about-title" className="mx-auto max-w-[88rem] px-4 pt-24 sm:px-6 lg:px-10">
      <div className="grid gap-8 lg:grid-cols-[18rem_1fr] lg:gap-16">
        <h2 id="about-title" className="text-[clamp(2rem,4.4vw,3.5rem)] font-bold">
          {t.about.title}
        </h2>
        <p className="max-w-[46ch] font-display text-[clamp(1.35rem,2.4vw,2rem)] leading-[1.4] font-normal tracking-[-0.01em]">{text}</p>
      </div>
    </section>
  );
}

/* ---------------- Басшылық ---------------- */
export function Leadership({ lang, t, head, formsEnabled }: { lang: Locale; t: Dict; head: Leader; formsEnabled: boolean }) {
  return (
    <section id="leadership" aria-labelledby="leadership-title" className="mx-auto max-w-[88rem] px-4 pt-24 sm:px-6 lg:px-10">
      <h2 id="leadership-title" className="mb-10 text-[clamp(2rem,4.4vw,3.5rem)] font-bold">
        {t.leadership.title}
      </h2>
      <div className="grid overflow-hidden rounded-3xl bg-card ring-1 ring-line md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="relative aspect-[4/5] bg-white md:aspect-auto md:min-h-[38rem]">
          <Image src={head.photo} alt={head.photoAlt[lang]} fill sizes="(min-width:768px) 40vw, 100vw" className="object-cover object-top" />
        </div>
        <div className="flex flex-col justify-center gap-6 p-8 sm:p-12 lg:p-16">
          <div>
            <h3 className="text-[clamp(2rem,3.6vw,3.25rem)] font-bold">{head.name[lang]}</h3>
            <p className="mt-3 text-lg font-medium text-syr-ink">{head.position[lang]}</p>
          </div>
          <p className="max-w-[62ch] text-lg leading-relaxed text-ink-soft">{head.bio[lang]}</p>
          <div>
            <HeadAppealDialog lang={lang} t={t} enabled={formsEnabled} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Бөлімдер ---------------- */
export function Departments({ lang, t, people }: { lang: Locale; t: Dict; people: Leader[] }) {
  const accents = ["bg-green", "bg-syr", "bg-orange"];
  return (
    <Section id="departments" title={t.departments.title}>
      <ul className="grid gap-x-8 gap-y-14 md:grid-cols-3">
        {people.map((p, i) => (
          <li key={p.id} className="flex flex-col">
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-white ring-1 ring-line">
              <Image src={p.photo} alt={p.photoAlt[lang]} fill sizes="(min-width:768px) 30vw, 100vw" className="object-cover object-top" />
            </div>
            <span aria-hidden className={cn("mt-6 block h-1.5 w-14 rounded-full", accents[i % 3])} />
            <h3 className="mt-4 text-[1.35rem] leading-snug font-semibold">{p.position[lang]}</h3>
            <p className="mt-2 text-ink-soft">
              {t.departments.head}: <span className="font-medium text-ink">{p.name[lang]}</span>
            </p>
            <p className="mt-4 leading-relaxed text-ink-soft">{p.bio[lang]}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ---------------- Мүмкіндіктер (bento) ---------------- */
const bento: Record<OpportunityCategory, string> = {
  career: "sm:col-span-2 lg:row-span-2 bg-[#0a7434] text-white",
  education: "sm:col-span-2 bg-[#0a8fd6] text-[#03131c]",
  grants: "bg-[#ef7d10] text-[#2a1300]",
  business: "bg-card ring-1 ring-line",
  volunteer: "lg:row-span-2 bg-facade text-[#0f2638]",
  practice: "bg-card ring-1 ring-line",
  courses: "bg-card ring-1 ring-line",
  trainings: "bg-deep text-white",
  idea: "sm:col-span-2 bg-ink text-paper dark:bg-paper-2 dark:text-ink",
  consult: "bg-card ring-1 ring-line",
};

export function Opportunities({ lang, t, items }: { lang: Locale; t: Dict; items: OpportunityItem[] }) {
  return (
    <Section id="opportunities" title={t.opportunities.title} lead={t.opportunities.lead}>
      <ul className="grid auto-rows-[minmax(9.5rem,auto)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {opportunityCategories.map((c) => {
          const n = items.filter((i) => i.category === c).length;
          return (
            <li key={c} className={cn("group relative flex rounded-2xl", bento[c])}>
              <Link href={`/${lang}/opportunities/${c}`} className="flex w-full flex-col justify-between gap-6 rounded-2xl p-6">
                <span className="font-display text-[clamp(1.25rem,1.8vw,1.7rem)] leading-tight font-semibold">{t.categories[c]}</span>
                <span className="text-sm">{n > 0 ? t.opportunities.count.replace("{n}", String(n)) : t.opportunities.soon}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/* ---------------- Жаңалықтар ---------------- */
export function fmtDate(iso: string | null, lang: Locale) {
  if (!iso) return "";
  return new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "kk-KZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Qyzylorda" }).format(new Date(iso));
}

export function NewsGrid({ lang, t, items }: { lang: Locale; t: Dict; items: NewsItem[] }) {
  if (!items.length) return <EmptyState>{t.news.empty}</EmptyState>;
  return (
    <ul className="grid gap-x-8 gap-y-12 md:grid-cols-3">
      {items.map((n, i) => (
        <li key={n.id} className={cn(i === 0 && items.length > 2 && "md:col-span-2 md:row-span-2")}>
          <Link href={`/${lang}/news/${n.slug}`} className="group block">
            {n.cover_url && (
              <div className={cn("relative overflow-hidden rounded-2xl bg-paper-2", i === 0 && items.length > 2 ? "aspect-[16/10]" : "aspect-[4/3]")}>
                <Image src={n.cover_url} alt="" fill sizes="(min-width:768px) 50vw, 100vw" className="object-cover" />
              </div>
            )}
            <time dateTime={n.published_at ?? undefined} className="mt-4 block text-sm text-ink-soft">
              {fmtDate(n.published_at, lang)}
            </time>
            <h3 className={cn("mt-1 font-semibold group-hover:underline", i === 0 && items.length > 2 ? "text-3xl" : "text-xl")}>{pick(n, "title", lang)}</h3>
            {pick(n, "excerpt", lang) && <p className="mt-2 text-ink-soft">{pick(n, "excerpt", lang)}</p>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Жобалар ---------------- */
export function ProjectsList({ lang, t, items }: { lang: Locale; t: Dict; items: ProjectItem[] }) {
  if (!items.length) return <EmptyState>{t.projects.empty}</EmptyState>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((p) => (
        <li key={p.id} className="grid gap-4 py-8 md:grid-cols-[1fr_2fr] md:gap-10">
          <h3 className="text-2xl font-semibold">{pick(p, "title", lang)}</h3>
          <div className="flex gap-6">
            <p className="max-w-[62ch] text-ink-soft">{pick(p, "summary", lang)}</p>
            {p.cover_url && (
              <div className="relative hidden aspect-[4/3] w-48 shrink-0 overflow-hidden rounded-xl sm:block">
                <Image src={p.cover_url} alt="" fill sizes="12rem" className="object-cover" />
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Медиатека ---------------- */
function youtubeId(url: string) {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  return m?.[1] ?? null;
}

export function MediaGallery({ lang, t, items }: { lang: Locale; t: Dict; items: MediaItem[] }) {
  if (!items.length) return <EmptyState>{t.media.empty}</EmptyState>;
  const photos = items.filter((i) => i.kind === "photo");
  const videos = items.filter((i) => i.kind === "video");
  return (
    <div className="grid gap-12">
      {photos.length > 0 && (
        <div>
          <h3 className="mb-4 text-xl font-semibold">{t.media.photos}</h3>
          <ul className="columns-2 gap-3 md:columns-4">
            {photos.map((p) => (
              <li key={p.id} className="mb-3 break-inside-avoid">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl">
                  <Image src={p.thumb_url || p.url} alt={pick(p, "title", lang) || ""} width={600} height={450} className="h-auto w-full" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {videos.length > 0 && (
        <div>
          <h3 className="mb-4 text-xl font-semibold">{t.media.videos}</h3>
          <ul className="grid gap-6 md:grid-cols-2">
            {videos.map((v) => {
              const yt = youtubeId(v.url);
              const title = pick(v, "title", lang) || t.media.videos;
              return (
                <li key={v.id}>
                  <div className="aspect-video overflow-hidden rounded-xl bg-paper-2">
                    {yt ? (
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${yt}`}
                        title={title}
                        loading="lazy"
                        allow="accelerometer; encrypted-media; picture-in-picture"
                        allowFullScreen
                        className="size-full"
                      />
                    ) : (
                      <video src={v.url} controls preload="none" poster={v.thumb_url ?? undefined} className="size-full" aria-label={title} />
                    )}
                  </div>
                  <p className="mt-2 font-medium">{title}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ---------------- Статистика (тек нақты мәндер болса) ---------------- */
export function Stats({ lang, t, items }: { lang: Locale; t: Dict; items: StatItem[] }) {
  if (!items.length) return null;
  const nf = new Intl.NumberFormat(lang === "ru" ? "ru-RU" : "kk-KZ");
  return (
    <Section id="stats" title={t.stats.title}>
      <dl className="grid gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line sm:grid-cols-2 lg:grid-cols-5">
        {items.map((s) => (
          <div key={s.key} className="bg-card p-6">
            <dt className="text-sm text-ink-soft">{lang === "ru" ? s.label_ru : s.label_kz}</dt>
            <dd className="mt-2 font-display text-4xl font-bold">{nf.format(Number(s.value))}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/* ---------------- Байланыс ---------------- */
export function ContactsSection({ lang, t, contacts, formsEnabled }: { lang: Locale; t: Dict; contacts: Contacts; formsEnabled: boolean }) {
  const address = lang === "ru" ? contacts.address_ru || contacts.address_kz : contacts.address_kz;
  const hours = lang === "ru" ? contacts.hours_ru || contacts.hours_kz : contacts.hours_kz;
  return (
    <Section id="contacts" title={t.contacts.title}>
      <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <dl className="grid gap-6">
            {contacts.instagram && (
              <div>
                <dt className="text-sm text-ink-soft">{t.contacts.instagram}</dt>
                <dd>
                  <a
                    href={`https://instagram.com/${contacts.instagram}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-display text-[clamp(1.75rem,3.4vw,2.75rem)] font-semibold underline decoration-facade decoration-4 underline-offset-8 hover:decoration-syr"
                  >
                    @{contacts.instagram}
                  </a>
                </dd>
              </div>
            )}
            {address && (
              <div>
                <dt className="text-sm text-ink-soft">{t.contacts.address}</dt>
                <dd className="text-lg">{address}</dd>
              </div>
            )}
            {contacts.phone && (
              <div>
                <dt className="text-sm text-ink-soft">{t.contacts.phone}</dt>
                <dd className="text-lg">
                  <a href={`tel:${contacts.phone.replace(/[^\d+]/g, "")}`} className="underline">
                    {contacts.phone}
                  </a>
                </dd>
              </div>
            )}
            {contacts.email && (
              <div>
                <dt className="text-sm text-ink-soft">{t.contacts.email}</dt>
                <dd className="text-lg">
                  <a href={`mailto:${contacts.email}`} className="underline">
                    {contacts.email}
                  </a>
                </dd>
              </div>
            )}
            {hours && (
              <div>
                <dt className="text-sm text-ink-soft">{t.contacts.hours}</dt>
                <dd className="text-lg">{hours}</dd>
              </div>
            )}
          </dl>
          {(!address || !contacts.phone) && <p className="mt-8 max-w-md text-sm text-ink-soft">{t.contacts.pending}</p>}
        </div>
        <div className="rounded-3xl bg-card p-6 ring-1 ring-line sm:p-10">
          <h3 className="mb-6 text-2xl font-semibold">{t.form.feedbackTitle}</h3>
          <ApplicationForm kind="feedback" lang={lang} t={t} enabled={formsEnabled} withDistrict />
        </div>
      </div>
    </Section>
  );
}
