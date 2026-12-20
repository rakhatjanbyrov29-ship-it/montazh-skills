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

/** Тақырыптық мұқабалар (public/img/news-covers/*.svg, 16:9). */
export const NEWS_COVERS = ["sport", "education", "volunteer", "culture", "policy", "general"] as const;
export type NewsCover = (typeof NEWS_COVERS)[number];

const COVER_BY_CATEGORY: Record<NewsCategory, NewsCover> = {
  sport: "sport",
  education: "education",
  grants: "education",
  volunteer: "volunteer",
  culture: "culture",
  policy: "policy",
  career: "general",
  other: "general",
};

/** Суретке рұқсат жоқ немесе сурет жоқ жаңалыққа арналған фирмалық мұқаба. */
export function coverFor(category: NewsCategory | null | undefined): string {
  const name = (category && COVER_BY_CATEGORY[category]) || "general";
  return `/img/news-covers/${name}.svg`;
}

/**
 * Бір санаттағы қатар тұрған карточкалар бірдей болмауы үшін мұқабаның
 * тұрақты нұсқасы (0–3): жаңалық идентификаторынан есептеледі.
 */
export function coverVariant(id: string): 0 | 1 | 2 | 3 {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 4) as 0 | 1 | 2 | 3;
}
