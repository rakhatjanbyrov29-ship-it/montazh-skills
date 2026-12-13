import type { Dict, Locale } from "@/lib/i18n";

export function navItems(lang: Locale, t: Dict) {
  const home = `/${lang}`;
  return [
    { href: `${home}#about`, label: t.nav.about },
    { href: `${home}#leadership`, label: t.nav.leadership },
    { href: `${home}#departments`, label: t.nav.departments },
    { href: `${home}#opportunities`, label: t.nav.opportunities },
    { href: `${home}#projects`, label: t.nav.projects },
    { href: `${home}/news`, label: t.nav.news },
    { href: `${home}/events`, label: t.nav.events },
    { href: `${home}#media`, label: t.nav.media },
    { href: `${home}#contacts`, label: t.nav.contacts },
  ];
}
