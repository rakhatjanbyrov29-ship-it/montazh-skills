import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Leader } from "@/content/org";
import { ArrowUpRight } from "lucide-react";
import type { Contacts, FeedItem, MediaItem, OpportunityCard, OpportunityItem, ProjectItem, StatItem } from "@/lib/data";
import { NEWS_CATEGORIES, coverFor, coverVariant, type NewsFilters } from "@/lib/news-filters";
import { opportunityCategories, pick, type Dict, type Locale, type OpportunityCategory } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ExternalCover } from "./external-cover";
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
  return <p className="glass rounded-2xl p-8 text-ink-soft">{children}</p>;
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
      <div className="glass grid overflow-hidden rounded-3xl md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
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
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-white shadow-[0_12px_32px_-16px_rgb(84_58_32/0.35)] ring-1 ring-[var(--glass-border)]">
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

/* ---------------- Мүмкіндіктер: фотосуретті карточкалар ---------------- */
/** Компьютерде 4 баған: соңғы екі карточка кең болып, қатарды толтырады. */
const wideOnDesktop: Partial<Record<OpportunityCategory, string>> = {
  idea: "lg:col-span-2",
  consult: "lg:col-span-2",
};

export function Opportunities({
  lang,
  t,
  items,
  cards,
}: {
  lang: Locale;
  t: Dict;
  items: OpportunityItem[];
  cards: Record<OpportunityCategory, OpportunityCard>;
}) {
  return (
    <Section id="opportunities" title={t.opportunities.title} lead={t.opportunities.lead}>
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {opportunityCategories.map((c) => {
          const n = items.filter((i) => i.category === c).length;
          const card = cards[c];
          return (
            <li key={c} className={cn("flex", wideOnDesktop[c])}>
              <Link
                href={`/${lang}/opportunities/${c}`}
                className="group relative isolate flex min-h-[14.5rem] w-full flex-col overflow-hidden rounded-2xl bg-[#2b2119] text-white shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:min-h-[17rem] sm:rounded-3xl lg:min-h-[20rem] motion-safe:hover:-translate-y-1 hover:shadow-[0_22px_48px_-18px_rgba(0,0,0,0.55)]"
              >
                <Image
                  src={card.image}
                  alt=""
                  fill
                  sizes={wideOnDesktop[c] ? "(min-width: 1024px) 50vw, 50vw" : "(min-width: 1024px) 25vw, 50vw"}
                  unoptimized={card.image.startsWith("http")}
                  className="-z-20 object-cover transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.06]"
                />
                {/* 45% мөлдір қара градиент: мәтін тұрған төменгі бөлікте толық күшінде */}
                <span
                  aria-hidden
                  className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(0,0,0,0.12)_0%,rgba(0,0,0,0.3)_38%,rgba(0,0,0,0.45)_62%,rgba(0,0,0,0.45)_100%)] transition-opacity duration-500"
                />
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-[linear-gradient(180deg,transparent,rgba(0,0,0,0.25))] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                />

                <span className="flex items-start justify-between gap-2 p-3 sm:p-5">
                  <span className="rounded-full bg-black/35 px-2.5 py-1 text-[0.7rem] leading-none font-medium tracking-wide backdrop-blur-md ring-1 ring-white/25 sm:text-xs">
                    {n > 0 ? t.opportunities.count.replace("{n}", String(n)) : t.opportunities.soon}
                  </span>
                  <span
                    aria-hidden
                    className="grid size-8 shrink-0 place-items-center rounded-full bg-black/35 ring-1 ring-white/25 backdrop-blur-md transition-[background-color,color,transform] duration-500 group-hover:bg-white group-hover:text-[#2b2119] motion-safe:group-hover:rotate-45 sm:size-10"
                  >
                    <ArrowUpRight className="size-4 sm:size-5" />
                  </span>
                </span>

                <span className="mt-auto block p-3 pt-0 [text-shadow:0_1px_2px_rgba(0,0,0,0.35),0_2px_16px_rgba(0,0,0,0.45)] sm:p-5 sm:pt-0 lg:p-6 lg:pt-0">
                  <span className="block font-display text-[1.02rem] leading-[1.12] font-semibold tracking-[-0.01em] sm:text-[1.35rem] lg:text-[clamp(1.35rem,1.6vw,1.65rem)]">
                    {card.title}
                  </span>
                  <span className="mt-1.5 line-clamp-3 block text-[0.78rem] leading-snug text-white/90 sm:mt-2 sm:text-sm sm:leading-relaxed">
                    {card.description}
                  </span>
                </span>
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

/**
 * Жаңалық мұқабасы: барлық карточкада 16:9, дөңгелек бұрыштар.
 * Сыртқы сурет тек дереккөз рұқсат берсе (data.ts: images_allowed) көрсетіледі,
 * әйтпесе — санатқа сай фирмалық мұқаба. Фирмалық мұқаба сыртқы суреттің астында
 * тұрады: сурет ашылмаса (жойылған, тыйым салынған), карточка бос қалмайды.
 */
/** Мұқабаның нұсқалары: айна және сәл үлкейтілген кадр. */
const COVER_VARIANTS = ["", "-scale-x-100", "origin-top-left scale-[1.18]", "origin-[48%_100%] -scale-x-[1.18] scale-y-[1.18]"] as const;

function NewsCover({ item: n, t }: { item: FeedItem; t: Dict }) {
  const external = n.kind === "external";
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-paper-2 dark:brightness-90">
      {/* eslint-disable-next-line @next/next/no-img-element -- статикалық SVG, оңтайландыру қажет емес */}
      <img
        src={coverFor(n.category)}
        alt=""
        width={1600}
        height={900}
        loading="lazy"
        decoding="async"
        className={cn("absolute inset-0 h-full w-full object-cover", COVER_VARIANTS[coverVariant(n.id)])}
      />
      {n.image &&
        (external ? (
          <ExternalCover src={n.image} />
        ) : (
          <Image src={n.image} alt="" fill loading="lazy" sizes="(min-width:768px) 66vw, 100vw" className="object-cover" />
        ))}
      {external && !n.image && n.category && n.category !== "other" && (
        <span className="glass absolute bottom-3 left-3 rounded-full px-3 py-1 text-sm font-medium text-ink">{t.news.category[n.category]}</span>
      )}
    </div>
  );
}

export function NewsGrid({ lang, t, items, emptyText }: { lang: Locale; t: Dict; items: FeedItem[]; emptyText?: ReactNode }) {
  if (!items.length) return <EmptyState>{emptyText ?? t.news.empty}</EmptyState>;
  return (
    <ul className="grid gap-x-8 gap-y-12 md:grid-cols-3">
      {items.map((n, i) => {
        const big = i === 0 && items.length > 2;
        const external = n.kind === "external";
        const body = (
          <>
            <NewsCover item={n} t={t} />
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
              <time dateTime={n.published_at ?? undefined}>{fmtDate(n.published_at, lang)}</time>
              {external && n.source && (
                <span className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5">
                  {n.source}
                  {n.lang && n.lang !== lang && <span className="uppercase">· {n.lang === "kz" ? "ҚАЗ" : "РУС"}</span>}
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </span>
              )}
            </div>
            <h3 lang={external && n.lang ? (n.lang === "kz" ? "kk" : "ru") : undefined} className={cn("mt-1 font-semibold group-hover:underline", big ? "text-3xl" : "text-xl")}>
              {n.title}
            </h3>
            {n.excerpt && <p className={cn("mt-2 text-ink-soft", external && "line-clamp-4")}>{n.excerpt}</p>}
          </>
        );
        return (
          <li key={n.id} className={cn(big && "md:col-span-2 md:row-span-2")}>
            {external ? (
              <a href={n.href} target="_blank" rel="noopener noreferrer nofollow" className="group block" aria-label={`${n.title} — ${n.source ?? ""}, ${t.news.external}`}>
                {body}
              </a>
            ) : (
              <Link href={n.href} className="group block">
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Жаңалықтар бөліміндегі сүзгілер: сілтемелер (JavaScript-сіз жұмыс істейді). */
export function NewsFilterBar({ lang, t, filters }: { lang: Locale; t: Dict; filters: NewsFilters }) {
  const href = (patch: Partial<NewsFilters>) => {
    const next = { ...filters, ...patch };
    const q = new URLSearchParams();
    if (next.region) q.set("region", next.region);
    if (next.category) q.set("category", next.category);
    if (next.lang) q.set("lang", next.lang);
    const qs = q.toString();
    return `/${lang}/news${qs ? `?${qs}` : ""}#news`;
  };
  const chip = (active: boolean) =>
    cn(
      "rounded-full px-4 py-2 text-sm font-medium transition-colors",
      active ? "bg-ink text-paper" : "glass-button hover:bg-white/55 dark:hover:bg-white/10",
    );
  const groups: { label: string; options: { key: string; label: string; active: boolean; to: string }[] }[] = [
    {
      label: t.news.region.label,
      options: [
        { key: "all", label: t.news.region.all, active: !filters.region, to: href({ region: undefined }) },
        ...(["qyzylorda", "kz"] as const).map((r) => ({ key: r, label: t.news.region[r], active: filters.region === r, to: href({ region: r }) })),
      ],
    },
    {
      label: t.news.category.label,
      options: [
        { key: "all", label: t.news.category.all, active: !filters.category, to: href({ category: undefined }) },
        ...NEWS_CATEGORIES.map((c) => ({ key: c, label: t.news.category[c], active: filters.category === c, to: href({ category: c }) })),
      ],
    },
    {
      label: t.news.language.label,
      options: [
        { key: "all", label: t.news.language.all, active: !filters.lang, to: href({ lang: undefined }) },
        ...(["kz", "ru"] as const).map((l) => ({ key: l, label: t.news.language[l], active: filters.lang === l, to: href({ lang: l }) })),
      ],
    },
  ];
  return (
    <nav aria-label={t.news.filtersLabel} className="mb-10 grid gap-4">
      {groups.map((g) => (
        <div key={g.label} className="flex flex-wrap items-center gap-2">
          <span className="mr-1 w-full text-sm text-ink-soft sm:w-auto sm:min-w-20">{g.label}</span>
          {g.options.map((o) => (
            <Link key={o.key} href={o.to} scroll={false} aria-current={o.active ? "true" : undefined} className={chip(o.active)}>
              {o.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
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
      <dl className="glass grid gap-px overflow-hidden rounded-2xl sm:grid-cols-2 lg:grid-cols-5">
        {items.map((s) => (
          <div key={s.key} className="p-6">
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
        <div className="glass rounded-3xl p-6 sm:p-10">
          <h3 className="mb-6 text-2xl font-semibold">{t.form.feedbackTitle}</h3>
          <ApplicationForm kind="feedback" lang={lang} t={t} enabled={formsEnabled} withDistrict />
        </div>
      </div>
    </Section>
  );
}
