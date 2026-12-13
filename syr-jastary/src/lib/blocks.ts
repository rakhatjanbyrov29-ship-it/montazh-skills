/** Бет конструкторының блоктары. Әр мәтін өрісі екі тілде: { kz, ru }. */
export type L = { kz: string; ru: string };

export type Block =
  | { id: string; type: "heading"; text: L; level: 2 | 3 }
  | { id: string; type: "text"; text: L }
  | { id: string; type: "photo"; url: string; alt: L; caption: L }
  | { id: string; type: "video"; url: string; title: L }
  | { id: string; type: "gallery"; images: { url: string; alt: L }[] }
  | { id: string; type: "carousel"; images: { url: string; alt: L }[] }
  | { id: string; type: "cards"; items: { title: L; text: L; url: string }[] }
  | { id: string; type: "buttons"; items: { label: L; url: string }[] }
  | { id: string; type: "banner"; title: L; text: L; url: string; label: L; tone: "green" | "blue" | "orange" | "yellow" | "ink" }
  | { id: string; type: "stats"; items: { value: string; label: L }[] }
  | { id: string; type: "faq"; items: { q: L; a: L }[] }
  | { id: string; type: "contact" }
  | { id: string; type: "form"; title: L };

export type BlockType = Block["type"];

export const blockTypes: BlockType[] = [
  "heading",
  "text",
  "photo",
  "video",
  "gallery",
  "carousel",
  "cards",
  "buttons",
  "banner",
  "stats",
  "faq",
  "contact",
  "form",
];

export const blockLabels: Record<BlockType, string> = {
  heading: "Тақырып",
  text: "Мәтін",
  photo: "Фото",
  video: "Видео",
  gallery: "Галерея",
  carousel: "Карусель",
  cards: "Карточкалар",
  buttons: "Батырмалар",
  banner: "Баннер",
  stats: "Статистика",
  faq: "Сұрақ-жауап (FAQ)",
  contact: "Байланыс блогы",
  form: "Кері байланыс формасы",
};

const e = (): L => ({ kz: "", ru: "" });
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

export function newBlock(type: BlockType): Block {
  const id = uid();
  switch (type) {
    case "heading":
      return { id, type, text: e(), level: 2 };
    case "text":
      return { id, type, text: e() };
    case "photo":
      return { id, type, url: "", alt: e(), caption: e() };
    case "video":
      return { id, type, url: "", title: e() };
    case "gallery":
    case "carousel":
      return { id, type, images: [] };
    case "cards":
      return { id, type, items: [] };
    case "buttons":
      return { id, type, items: [] };
    case "banner":
      return { id, type, title: e(), text: e(), url: "", label: e(), tone: "green" };
    case "stats":
      return { id, type, items: [] };
    case "faq":
      return { id, type, items: [] };
    case "contact":
      return { id, type };
    case "form":
      return { id, type, title: e() };
  }
}

/** Сілтеме қауіпсіз бе: тек http(s), mailto, tel немесе сайт ішіндегі жол */
export function safeUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const u = url.trim();
  if (/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(u)) return u;
  return null;
}
