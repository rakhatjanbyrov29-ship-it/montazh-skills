// KAISAR MEDIA CENTER — общие типы. Постер = список элементов, нарисованных на canvas в полном разрешении.

export type Lang = "kk" | "ru" | "en";
export type T3 = Record<Lang, string>;
export type Kind = "matchday" | "lineup" | "halftime" | "fulltime" | "goal" | "poll" | "motm" | "table" | "calendar" | "birthday" | "pstats";
export type Style = "minimal" | "dynamic" | "cinematic";
export type FormatId = "post" | "story" | "square" | "led";

export const KINDS: Kind[] = ["matchday", "lineup", "halftime", "fulltime", "goal", "poll", "motm", "table", "calendar", "birthday", "pstats"];
export const STYLES: Style[] = ["minimal", "dynamic", "cinematic"];
export const FORMAT_IDS: FormatId[] = ["post", "story", "square", "led"];
export const FORMATS: Record<FormatId, { w: number; h: number; name: string }> = {
  post: { w: 1080, h: 1350, name: "Instagram Post" },
  story: { w: 1080, h: 1920, name: "Instagram Story" },
  square: { w: 1080, h: 1080, name: "Квадрат" },
  led: { w: 1920, h: 1080, name: "LED-экран" },
};

export type Stops = [number, string][];
export type Paint = string | { lin: [number, number, number, number]; stops: Stops } | { rad: [number, number, number, number]; stops: Stops };
export interface Box { x: number; y: number; w: number; h: number }

interface Base {
  id: string;
  /** Слой: элементы одного слоя двигаются и масштабируются вместе. */
  layer?: string;
  /** Подпись для поля редактирования (текст / фото). */
  label?: string;
  opacity?: number;
  blend?: GlobalCompositeOperation;
  rot?: number;
}
export interface RectEl extends Base { t: "rect"; x: number; y: number; w: number; h: number; fill: Paint; r?: number | number[]; stroke?: { color: string; width: number }; skew?: number; shadow?: Shadow }
export interface PolyEl extends Base { t: "poly"; pts: [number, number][]; fill: Paint }
export interface Shadow { color: string; blur: number; x?: number; y?: number }
export type Family = "display" | "sans" | "serif";
export interface TextEl extends Base {
  t: "text";
  x: number; y: number; w: number; h: number;
  text: string;
  font: Family;
  weight: number;
  italic?: boolean;
  size: number;
  color: Paint;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  /** межбуквенный интервал, доля кегля */
  ls?: number;
  /** межстрочный интервал, доля кегля */
  lh?: number;
  /** сколько строк допустимо (по умолчанию 1) */
  lines?: number;
  upper?: boolean;
  stroke?: { color: string; width: number };
  shadow?: Shadow;
  skew?: number;
  /** меньше этого кегля текст не уменьшается (тогда — отметка «не помещается») */
  minSize?: number;
}
export interface ImageEl extends Base {
  t: "image";
  x: number; y: number; w: number; h: number;
  src: string | null;
  fit: "cover" | "contain";
  /** точка привязки 0..1 */
  ax?: number; ay?: number;
  fade?: { top?: number; bottom?: number; left?: number; right?: number };
  round?: number | "circle";
  shadow?: Shadow;
  /** максимальное увеличение исходника (чтобы фото не «мылилось») */
  maxUp?: number;
  /** фото игрока: можно заменить в редакторе */
  photo?: boolean;
}
export interface FxEl extends Base {
  t: "fx";
  fx: "grain" | "halftone" | "stripes" | "vignette" | "lines" | "grid" | "dots";
  x: number; y: number; w: number; h: number;
  color?: string;
  size?: number;
  angle?: number;
  amount?: number;
  seed?: number;
}
export type El = RectEl | PolyEl | TextEl | ImageEl | FxEl;

export interface Layer { id: string; label: string }
export interface Built {
  els: El[];
  layers: Layer[];
  /** место для логотипов спонсоров и для стикера-ссылки Instagram */
  slots: { sponsor?: Box; sticker?: Box };
  /** каких данных не хватает (ничего не выдумываем — элемент просто не рисуется) */
  missing: string[];
  /** без этих данных постер не имеет смысла: экспорт выключен */
  blocked?: string;
}

export interface Pal { red: string; dark: string; light: string; gold: string }
export const DEFAULT_PAL: Pal = { red: "#d71920", dark: "#0b0b0d", light: "#ffffff", gold: "#c9a24a" };

/** Правка пользователя для слоя или текста. dx, dy — доли ширины/высоты постера. */
export interface Ov { dx?: number; dy?: number; s?: number; text?: string; color?: string; hidden?: boolean; src?: string }

export interface Source { fixture?: string; player?: string; poll?: string; event?: string; tournament?: string; date?: string }

export interface Design {
  kind: Kind;
  style: Style;
  format: FormatId;
  lang: Lang;
  src: Source;
  pal: Pal;
  bg: { color?: string; image?: string; dim: number };
  sponsors: string[];
  ov: Record<string, Ov>;
}
