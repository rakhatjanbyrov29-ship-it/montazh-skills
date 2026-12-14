"use client";

import { useEffect, useRef, useState } from "react";
import mapData from "@/data/kyzylorda-map.json";
import type { DistrictItem } from "@/lib/data";
import { districtIds, type DistrictId, type Dict, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type MapJson = {
  viewBox: string;
  river: string;
  districts: Record<string, { d: string; label: [number, number] }>;
};
const data = mapData as unknown as MapJson;

export function RegionMap({ lang, t, districts }: { lang: Locale; t: Dict; districts: DistrictItem[] }) {
  const [active, setActive] = useState<DistrictId | null>(null);
  const [hover, setHover] = useState<DistrictId | null>(null);
  const riverRef = useRef<SVGPathElement>(null);
  const info = active ? districts.find((d) => d.id === active) : undefined;

  // Өзен сызығы карта көрінгенде бір рет «ағады»
  useEffect(() => {
    const el = riverRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const len = el.getTotalLength();
    el.style.strokeDasharray = `${len}`;
    el.style.strokeDashoffset = `${len}`;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
          duration: 2400,
          easing: "cubic-bezier(.3,.6,.2,1)",
          fill: "forwards",
        });
        io.disconnect();
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const shown = hover ?? active;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr] lg:items-start">
      <figure className="relative">
        <svg
          viewBox={data.viewBox}
          className="h-auto w-full"
          role="group"
          aria-label={t.map.title}
        >
          <title>{t.map.title}</title>
          {districtIds.map((id) => {
            const d = data.districts[id];
            const isActive = active === id;
            const isShown = shown === id;
            return (
              <path
                key={id}
                d={d.d}
                role="button"
                tabIndex={0}
                aria-label={t.districts[id]}
                aria-pressed={isActive}
                onClick={() => setActive(id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActive(id);
                  }
                }}
                onMouseEnter={() => setHover(id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                className={cn(
                  "cursor-pointer stroke-paper transition-[fill] duration-200 outline-none [stroke-linejoin:round] [stroke-width:2.5]",
                  id === "qyzylorda" ? "fill-orange" : "fill-[color-mix(in_oklab,var(--facade-deep)_30%,var(--paper))]",
                  isShown && id !== "qyzylorda" && "fill-[color-mix(in_oklab,var(--facade-deep)_62%,var(--paper))]",
                  isActive && id !== "qyzylorda" && "fill-syr-ink",
                  "focus-visible:stroke-ink focus-visible:[stroke-width:4]",
                )}
              />
            );
          })}
          <path
            ref={riverRef}
            d={data.river}
            fill="none"
            className="pointer-events-none stroke-syr"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          />
          {districtIds.map((id) => {
            const [x, y] = data.districts[id].label;
            const isCity = id === "qyzylorda";
            return (
              <text
                key={id}
                x={isCity ? x - 34 : x}
                y={isCity ? y + 8 : y}
                textAnchor={isCity ? "end" : "middle"}
                paintOrder="stroke"
                className={cn(
                  "pointer-events-none fill-ink stroke-paper font-display text-[22px] font-semibold [stroke-width:5px] [stroke-linejoin:round]",
                  active === id && !isCity && "fill-white stroke-syr-ink dark:fill-paper",
                )}
                aria-hidden
              >
                {t.districtsShort[id]}
              </text>
            );
          })}
        </svg>
        <figcaption className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-soft">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="inline-block h-1 w-6 rounded bg-syr" />
            {t.map.river}
          </span>
          <span>{t.map.source}</span>
        </figcaption>
      </figure>

      <div>
        <ul className="grid grid-cols-2 gap-2">
          {districtIds.map((id) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setActive(id)}
                aria-pressed={active === id}
                className={cn(
                  "glass-button w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-white/55 dark:hover:bg-white/10",
                  active === id && "bg-ink text-paper ring-ink hover:bg-ink",
                )}
              >
                {t.districts[id]}
              </button>
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="glass mt-6 min-h-36 rounded-2xl p-6">
          {!active ? (
            <p className="text-ink-soft">{t.map.choose}</p>
          ) : (
            <>
              <h3 className="text-2xl font-semibold">{t.districts[active]}</h3>
              <DistrictContacts info={info} lang={lang} t={t} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function DistrictContacts({ info, lang, t }: { info?: DistrictItem; lang: Locale; t: Dict }) {
  const address = info ? (lang === "ru" ? info.address_ru || info.address_kz : info.address_kz) : null;
  const rows = [
    address && { k: t.contacts.address, v: address },
    info?.phone && { k: t.contacts.phone, v: <a href={`tel:${info.phone.replace(/[^\d+]/g, "")}`} className="underline">{info.phone}</a> },
    info?.email && { k: t.contacts.email, v: <a href={`mailto:${info.email}`} className="underline">{info.email}</a> },
    info?.instagram && {
      k: t.contacts.instagram,
      v: (
        <a href={`https://instagram.com/${info.instagram}`} target="_blank" rel="noopener noreferrer" className="underline">
          @{info.instagram}
        </a>
      ),
    },
  ].filter(Boolean) as { k: string; v: React.ReactNode }[];

  if (!rows.length) return <p className="mt-3 text-ink-soft">{t.map.noContacts}</p>;
  return (
    <dl className="mt-4 grid gap-3">
      {rows.map((r) => (
        <div key={r.k}>
          <dt className="text-sm text-ink-soft">{r.k}</dt>
          <dd className="font-medium">{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}
