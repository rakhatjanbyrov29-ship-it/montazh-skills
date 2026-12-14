import Image from "next/image";
import Link from "next/link";
import { safeUrl, type Block, type L } from "@/lib/blocks";
import type { Contacts } from "@/lib/data";
import type { Dict, Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ApplicationForm } from "./forms";
import { RichText } from "./rich-text";

const tones = {
  green: "bg-[#4b6a47] text-white",
  blue: "bg-[#4d5f70] text-white",
  orange: "bg-[#b06c34] text-white",
  yellow: "bg-[#e2c391] text-[#2b2119]",
  ink: "bg-ink text-paper",
};

function tx(v: L | undefined, lang: Locale) {
  if (!v) return "";
  return (lang === "ru" ? v.ru || v.kz : v.kz) ?? "";
}

function isRemoteOrLocal(url: string) {
  return /^\//.test(url) || url.includes("/storage/v1/object/public/");
}

function Img({ url, alt, sizes, className }: { url: string; alt: string; sizes: string; className?: string }) {
  if (isRemoteOrLocal(url)) return <Image src={url} alt={alt} fill sizes={sizes} className={cn("object-cover", className)} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading="lazy" className={cn("absolute inset-0 size-full object-cover", className)} />;
}

export function BlockRenderer({ blocks, lang, t, contacts, formsEnabled }: { blocks: Block[]; lang: Locale; t: Dict; contacts: Contacts; formsEnabled: boolean }) {
  return (
    <div className="grid gap-12">
      {blocks.map((b) => {
        switch (b.type) {
          case "heading":
            return b.level === 2 ? (
              <h2 key={b.id} className="text-[clamp(1.8rem,3.6vw,2.8rem)] font-bold">
                {tx(b.text, lang)}
              </h2>
            ) : (
              <h3 key={b.id} className="text-2xl font-semibold">
                {tx(b.text, lang)}
              </h3>
            );
          case "text":
            return <RichText key={b.id} text={tx(b.text, lang)} className="max-w-[68ch] text-lg leading-relaxed" />;
          case "photo": {
            const url = safeUrl(b.url);
            if (!url) return null;
            return (
              <figure key={b.id}>
                <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-paper-2">
                  <Img url={url} alt={tx(b.alt, lang)} sizes="(min-width:1024px) 60rem, 100vw" />
                </div>
                {tx(b.caption, lang) && <figcaption className="mt-2 text-sm text-ink-soft">{tx(b.caption, lang)}</figcaption>}
              </figure>
            );
          }
          case "video": {
            const m = b.url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
            const url = safeUrl(b.url);
            if (!url) return null;
            return (
              <div key={b.id} className="aspect-video overflow-hidden rounded-2xl bg-paper-2">
                {m ? (
                  <iframe src={`https://www.youtube-nocookie.com/embed/${m[1]}`} title={tx(b.title, lang) || "Video"} loading="lazy" allowFullScreen className="size-full" />
                ) : (
                  <video src={url} controls preload="none" className="size-full" aria-label={tx(b.title, lang)} />
                )}
              </div>
            );
          }
          case "gallery":
            return (
              <ul key={b.id} className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {b.images.map((im, i) => {
                  const url = safeUrl(im.url);
                  return url ? (
                    <li key={i} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-paper-2">
                      <Img url={url} alt={tx(im.alt, lang)} sizes="(min-width:768px) 30vw, 50vw" />
                    </li>
                  ) : null;
                })}
              </ul>
            );
          case "carousel":
            return (
              <ul key={b.id} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4" tabIndex={0} aria-label={t.media.photos}>
                {b.images.map((im, i) => {
                  const url = safeUrl(im.url);
                  return url ? (
                    <li key={i} className="relative aspect-[4/3] w-[80%] shrink-0 snap-start overflow-hidden rounded-2xl bg-paper-2 md:w-[45%]">
                      <Img url={url} alt={tx(im.alt, lang)} sizes="(min-width:768px) 45vw, 80vw" />
                    </li>
                  ) : null;
                })}
              </ul>
            );
          case "cards":
            return (
              <ul key={b.id} className="grid gap-4 md:grid-cols-3">
                {b.items.map((c, i) => {
                  const url = safeUrl(c.url);
                  const body = (
                    <>
                      <h3 className="text-xl font-semibold">{tx(c.title, lang)}</h3>
                      <p className="mt-2 text-ink-soft">{tx(c.text, lang)}</p>
                    </>
                  );
                  return (
                    <li key={i} className="glass rounded-2xl p-6">
                      {url ? (
                        <Link href={url} className="block hover:underline">
                          {body}
                        </Link>
                      ) : (
                        body
                      )}
                    </li>
                  );
                })}
              </ul>
            );
          case "buttons":
            return (
              <div key={b.id} className="flex flex-wrap gap-3">
                {b.items.map((btn, i) => {
                  const url = safeUrl(btn.url);
                  return url ? (
                    <Link key={i} href={url} className={cn("rounded-full px-6 py-3 font-medium", i === 0 ? "bg-ink text-paper shadow-[inset_0_1px_0_0_rgb(255_255_255/0.18)]" : "glass-button hover:bg-white/55 dark:hover:bg-white/10")}>
                      {tx(btn.label, lang)}
                    </Link>
                  ) : null;
                })}
              </div>
            );
          case "banner": {
            const url = safeUrl(b.url);
            return (
              <div key={b.id} className={cn("rounded-3xl p-8 sm:p-12", tones[b.tone] ?? tones.green)}>
                <h2 className="text-[clamp(1.8rem,3.6vw,2.8rem)] font-bold">{tx(b.title, lang)}</h2>
                {tx(b.text, lang) && <p className="mt-3 max-w-2xl text-lg opacity-90">{tx(b.text, lang)}</p>}
                {url && tx(b.label, lang) && (
                  <Link href={url} className="mt-6 inline-block rounded-full bg-white px-6 py-3 font-medium text-[#2b2119]">
                    {tx(b.label, lang)}
                  </Link>
                )}
              </div>
            );
          }
          case "stats":
            return (
              <dl key={b.id} className="glass grid gap-px overflow-hidden rounded-2xl sm:grid-cols-2 lg:grid-cols-4">
                {b.items.map((s, i) => (
                  <div key={i} className="p-6 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-line/60 sm:[&:not(:first-child)]:border-t-0 sm:[&:not(:first-child)]:border-l">
                    <dt className="text-sm text-ink-soft">{tx(s.label, lang)}</dt>
                    <dd className="mt-2 font-display text-4xl font-bold">{s.value}</dd>
                  </div>
                ))}
              </dl>
            );
          case "faq":
            return (
              <div key={b.id} className="divide-y divide-line border-y border-line">
                {b.items.map((f, i) => (
                  <details key={i} className="group py-4">
                    <summary className="cursor-pointer list-none text-lg font-semibold marker:hidden">
                      <span className="mr-3 inline-block transition-transform group-open:rotate-45" aria-hidden>
                        +
                      </span>
                      {tx(f.q, lang)}
                    </summary>
                    <RichText text={tx(f.a, lang)} className="mt-3 pl-7 text-ink-soft" />
                  </details>
                ))}
              </div>
            );
          case "contact":
            return (
              <div key={b.id} className="glass rounded-2xl p-6">
                <h2 className="text-2xl font-semibold">{t.contacts.title}</h2>
                {contacts.instagram && (
                  <p className="mt-3">
                    {t.contacts.instagram}:{" "}
                    <a href={`https://instagram.com/${contacts.instagram}`} target="_blank" rel="noopener noreferrer" className="font-medium underline">
                      @{contacts.instagram}
                    </a>
                  </p>
                )}
                {contacts.phone && <p className="mt-1">{t.contacts.phone}: {contacts.phone}</p>}
                {contacts.email && <p className="mt-1">{t.contacts.email}: {contacts.email}</p>}
              </div>
            );
          case "form":
            return (
              <div key={b.id} className="glass max-w-2xl rounded-2xl p-6 sm:p-10">
                <h2 className="mb-6 text-2xl font-semibold">{tx(b.title, lang) || t.form.feedbackTitle}</h2>
                <ApplicationForm kind="feedback" lang={lang} t={t} enabled={formsEnabled} />
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
