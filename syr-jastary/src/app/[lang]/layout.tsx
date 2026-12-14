import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { SiteBackdrop } from "@/components/site/backdrop";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { Providers } from "@/components/site/providers";
import { getBackgroundPhotos, getContacts, getSeo } from "@/lib/data";
import { getDict, isLocale, locales } from "@/lib/i18n";

export const revalidate = 60;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const seo = await getSeo();
  const t = getDict(lang);
  const title = seo?.[`title_${lang}`] || `Сыр жастары — ${t.orgName}`;
  const description = seo?.[`description_${lang}`] || t.hero.subtitle;
  return {
    metadataBase: new URL(siteUrl),
    title: { default: title, template: `%s — Сыр жастары` },
    description,
    alternates: { canonical: `/${lang}`, languages: { kk: "/kz", ru: "/ru" } },
    openGraph: { title, description, type: "website", locale: lang === "ru" ? "ru_RU" : "kk_KZ", images: ["/img/building.webp"] },
    icons: { icon: "/favicon.ico" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3ece2" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1511" },
  ],
};

export default async function LangLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDict(lang);
  const [contacts, backdrop] = await Promise.all([getContacts(), getBackgroundPhotos()]);
  return (
    <html lang={lang === "kz" ? "kk" : "ru"} suppressHydrationWarning>
      <body>
        <Providers>
          <SiteBackdrop photos={backdrop} />
          <a href="#main" className="skip-link">
            {t.skip}
          </a>
          <Header lang={lang} t={t} />
          <main id="main" tabIndex={-1} className="outline-none">
            {children}
          </main>
          <Footer lang={lang} t={t} instagram={contacts.instagram} />
        </Providers>
      </body>
    </html>
  );
}
