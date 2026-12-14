/** Фондық суреттер тізімімен жұмыс: таза функциялар (серверде де, тестте де). */
export type BgPhoto = { id: string; url: string };
export const MAX_BG_PHOTOS = 12;

export function normalize(value: unknown): BgPhoto[] {
  const list = (value as { photos?: unknown })?.photos;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is BgPhoto => typeof p?.id === "string" && typeof p?.url === "string" && /^(\/|https:\/\/)/.test(p.url))
    .slice(0, MAX_BG_PHOTOS);
}

export function add(list: BgPhoto[], urls: string[], makeId: () => string): BgPhoto[] {
  return [...list, ...urls.map((url) => ({ id: makeId(), url }))].slice(0, MAX_BG_PHOTOS);
}

export function replace(list: BgPhoto[], id: string, url: string): BgPhoto[] {
  return list.map((p) => (p.id === id ? { ...p, url } : p));
}

export function remove(list: BgPhoto[], id: string): BgPhoto[] {
  return list.filter((p) => p.id !== id);
}

export function move(list: BgPhoto[], id: string, delta: -1 | 1): BgPhoto[] {
  const i = list.findIndex((p) => p.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
