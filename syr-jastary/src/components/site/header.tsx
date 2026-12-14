"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Dict, Locale } from "@/lib/i18n";
import { ThemeToggle } from "./theme-toggle";
import { navItems } from "./nav";

export function Header({ lang, t }: { lang: Locale; t: Dict }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const other: Locale = lang === "kz" ? "ru" : "kz";
  const otherPath = pathname.replace(/^\/(kz|ru)(?=\/|$)/, `/${other}`);
  const items = navItems(lang, t);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--glass-border)] bg-[var(--glass-strong)] shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.25),0_8px_24px_-18px_rgb(84_58_32/0.35)] backdrop-blur-[22px] backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-[88rem] items-center gap-4 px-4 sm:px-6 lg:px-10">
        <Link href={`/${lang}`} className="flex shrink-0 items-center gap-3">
          <span className="flex size-11 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-[var(--glass-border)] shadow-[0_2px_8px_-2px_rgb(84_58_32/0.25)]">
            <Image src="/img/logo.jpg" alt="" width={44} height={47} className="h-auto w-9" priority />
          </span>
          <span className="sr-only font-display text-[0.95rem] leading-tight font-semibold sm:not-sr-only sm:block">
            Сыр жастары
            <span className="block text-xs font-normal text-ink-soft xl:hidden 2xl:block">{t.orgName}</span>
          </span>
        </Link>

        <nav aria-label={t.menu} className="ml-auto hidden xl:block">
          <ul className="flex items-center gap-0.5 text-[0.9rem]">
            {items.map((it) => (
              <li key={it.href}>
                <Link href={it.href} className="rounded-full px-2.5 py-2 whitespace-nowrap text-ink-soft transition-colors hover:bg-white/45 hover:text-ink dark:hover:bg-white/10">
                  {it.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1 xl:ml-2">
          <Link
            href={otherPath}
            hrefLang={other === "kz" ? "kk" : "ru"}
            lang={other === "kz" ? "kk" : "ru"}
            onClick={() => {
              document.cookie = `lang=${other}; path=/; max-age=31536000; samesite=lax`;
            }}
            className="rounded-full px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-white/45 dark:hover:bg-white/10"
          >
            {other === "kz" ? "ҚАЗ" : "РУС"}
            <span className="sr-only"> — {t.switchLang}</span>
          </Link>
          <ThemeToggle labels={{ light: t.themeLight, dark: t.themeDark }} />
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full transition-colors hover:bg-white/45 xl:hidden dark:hover:bg-white/10"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? t.close : t.menu}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </div>

      <nav
        id="mobile-nav"
        aria-label={t.menu}
        hidden={!open}
        className="border-t border-[var(--glass-border)] px-4 pt-2 pb-6 xl:hidden"
      >
        <ul className="grid gap-1 sm:grid-cols-2">
          {items.map((it) => (
            <li key={it.href}>
              <Link
                href={it.href}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-3 font-display text-lg font-medium hover:bg-white/45 dark:hover:bg-white/10"
              >
                {it.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
