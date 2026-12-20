import type { Locale } from "@/lib/i18n";

/** Агрегатор санаттары (src/lib/aggregator/classify.ts және SQL check-пен бірдей). */
export const NEWS_CATEGORIES = ["education", "grants", "volunteer", "career", "sport", "culture", "policy", "other"] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];
export type NewsRegion = "qyzylorda" | "kz";
export type NewsFilters = { region?: NewsRegion; category?: NewsCategory; lang?: Locale };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** URL параметрлерін тексеріп, тек рұқсат етілген мәндерді қалдырады. */
export function parseNewsFilters(sp: Record<string, string | string[] | undefined>): NewsFilters {
  const region = one(sp.region);
  const category = one(sp.category);
  const lang = one(sp.lang);
  return {
    region: region === "qyzylorda" || region === "kz" ? region : undefined,
    category: (NEWS_CATEGORIES as readonly string[]).includes(category ?? "") ? (category as NewsCategory) : undefined,
    lang: lang === "kz" || lang === "ru" ? lang : undefined,
  };
}
