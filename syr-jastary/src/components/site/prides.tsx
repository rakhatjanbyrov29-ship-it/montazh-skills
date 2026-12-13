"use client";

import Image from "next/image";
import { useState } from "react";
import type { PrideItem } from "@/lib/data";
import { pick, prideCategories, type Dict, type Locale, type PrideCategory } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Prides({ lang, t, items }: { lang: Locale; t: Dict; items: PrideItem[] }) {
  const [cat, setCat] = useState<PrideCategory | "all">("all");
  const shown = cat === "all" ? items : items.filter((i) => i.category === cat);
  return (
    <div>
      <div role="group" aria-label={t.prides.title} className="flex flex-wrap gap-2">
        {(["all", ...prideCategories] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={cn(
              "rounded-full px-4 py-2 text-sm ring-1 ring-line hover:bg-paper-2",
              cat === c && "bg-ink text-paper ring-ink hover:bg-ink",
            )}
          >
            {c === "all" ? t.prides.all : t.prideCategories[c]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line p-8 text-ink-soft">{t.prides.empty}</p>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((p) => (
            <li key={p.id}>
              {p.photo_url && (
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-paper-2">
                  <Image src={p.photo_url} alt={pick(p, "name", lang)} fill sizes="(min-width:1024px) 22vw, (min-width:640px) 45vw, 90vw" className="object-cover" />
                </div>
              )}
              <p className="mt-3 text-sm text-syr-ink">{t.prideCategories[p.category as PrideCategory]}</p>
              <h3 className="mt-1 text-lg font-semibold">{pick(p, "name", lang)}</h3>
              <p className="mt-1 text-ink-soft">{pick(p, "achievement", lang)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
