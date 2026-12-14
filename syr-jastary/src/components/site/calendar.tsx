"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { EventItem } from "@/lib/data";
import { pick, type Dict, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TZ = "Asia/Qyzylorda";

function ymd(iso: string) {
  // Қызылорда уақытымен күн
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function EventsCalendar({ lang, t, events, today }: { lang: Locale; t: Dict; events: EventItem[]; today: string }) {
  const [y0, m0] = today.split("-").map(Number);
  const [cursor, setCursor] = useState({ y: y0, m: m0 - 1 });
  const [selected, setSelected] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    for (const e of events) {
      const k = ymd(e.starts_at);
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [events]);

  const first = new Date(Date.UTC(cursor.y, cursor.m, 1));
  const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // дүйсенбіден бастаймыз
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const key = (d: number) => `${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const monthEvents = events.filter((e) => ymd(e.starts_at).startsWith(`${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}`));
  const list = selected ? byDay.get(selected) ?? [] : monthEvents;

  const move = (delta: number) => {
    setSelected(null);
    setCursor((c) => {
      const m = c.m + delta;
      return { y: c.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 };
    });
  };

  const fmtTime = new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "kk-KZ", { timeZone: TZ, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="glass rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <button type="button" onClick={() => move(-1)} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-white/45 dark:hover:bg-white/10" aria-label={t.events.prev}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <p className="font-display text-lg font-semibold" aria-live="polite">
            {t.months[cursor.m]} {cursor.y}
          </p>
          <button type="button" onClick={() => move(1)} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-white/45 dark:hover:bg-white/10" aria-label={t.events.next}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
        <table className="w-full table-fixed text-center text-sm">
          <thead>
            <tr>
              {t.weekdays.map((w) => (
                <th key={w} scope="col" className="pb-2 font-medium text-ink-soft">
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: cells.length / 7 }, (_, r) => (
              <tr key={r}>
                {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
                  if (!d) return <td key={i} />;
                  const k = key(d);
                  const has = byDay.has(k);
                  const isToday = k === today;
                  return (
                    <td key={i} className="p-0.5">
                      <button
                        type="button"
                        disabled={!has}
                        onClick={() => setSelected(selected === k ? null : k)}
                        aria-pressed={selected === k}
                        aria-label={`${d} ${t.months[cursor.m]}${has ? ` — ${byDay.get(k)!.length}` : ""}`}
                        className={cn(
                          "relative mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full",
                          has ? "font-semibold hover:bg-white/45 dark:hover:bg-white/10" : "text-ink-soft",
                          isToday && "ring-2 ring-syr-ink",
                          selected === k && "bg-ink text-paper shadow-[inset_0_1px_0_0_rgb(255_255_255/0.18)] hover:bg-ink",
                        )}
                      >
                        {d}
                        {has && <span aria-hidden className="absolute bottom-1 size-1.5 rounded-full bg-orange" />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        {list.length === 0 ? (
          <p className="glass rounded-2xl p-8 text-ink-soft">{t.events.empty}</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {list.map((e) => (
              <li key={e.id} className="grid gap-2 py-5 sm:grid-cols-[12rem_1fr_auto] sm:items-baseline sm:gap-6">
                <time dateTime={e.starts_at} className="text-sm font-medium text-syr-ink">
                  {fmtTime.format(new Date(e.starts_at))}
                </time>
                <div>
                  <h3 className="text-xl font-semibold">{pick(e, "title", lang)}</h3>
                  {pick(e, "place", lang) && (
                    <p className="mt-1 text-sm text-ink-soft">
                      {t.events.place}: {pick(e, "place", lang)}
                    </p>
                  )}
                </div>
                <Link href={`/${lang}/events/${e.id}`} className="glass-button justify-self-start rounded-full px-4 py-2 text-sm font-medium hover:bg-white/55 dark:hover:bg-white/10">
                  {e.registration_open ? t.events.register : t.news.readMore}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
