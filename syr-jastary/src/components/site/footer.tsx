import Image from "next/image";
import Link from "next/link";
import type { Dict, Locale } from "@/lib/i18n";
import { navItems } from "./nav";

export function Footer({ lang, t, instagram }: { lang: Locale; t: Dict; instagram: string | null }) {
  const items = navItems(lang, t);
  return (
    <footer className="mt-24 bg-ink text-paper dark:bg-[#06121b] dark:text-ink">
      <div className="mx-auto grid max-w-[88rem] gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.2fr_2fr] lg:px-10">
        <div className="flex items-start gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white">
            <Image src="/img/logo.jpg" alt="SYR JASTARY" width={56} height={60} className="h-auto w-13" />
          </span>
          <div>
            <p className="font-display text-xl font-semibold">Сыр жастары</p>
            <p className="mt-1 max-w-xs text-sm opacity-80">{t.orgName}</p>
            {instagram && (
              <a
                href={`https://instagram.com/${instagram}`}
                className="mt-4 inline-block text-sm underline decoration-facade decoration-2 underline-offset-4"
                rel="noopener noreferrer"
                target="_blank"
              >
                @{instagram}
              </a>
            )}
          </div>
        </div>
        <nav aria-label={t.menu}>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {items.map((it) => (
              <li key={it.href}>
                <Link href={it.href} className="opacity-85 hover:opacity-100 hover:underline">
                  {it.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-[88rem] flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs opacity-75 sm:px-6 lg:px-10">
          <p>
            © {new Date().getFullYear()} {t.orgName}. {t.footer.rights}
          </p>
          <Link href="/admin" className="hover:underline" prefetch={false}>
            {t.footer.admin}
          </Link>
        </div>
      </div>
    </footer>
  );
}
