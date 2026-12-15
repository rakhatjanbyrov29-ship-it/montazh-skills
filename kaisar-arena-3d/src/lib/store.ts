import { useSyncExternalStore } from "react";

export type Lang = "kk" | "ru" | "en";
export type Lighting = "day" | "sunset" | "night";
export type ViewMode = "overview" | "sector" | "seat";
/** Качество графики: подбирается автоматически по устройству и частоте кадров */
export type Quality = "high" | "medium" | "low";
/** Страницы продажи билетов поверх 3D-стадиона */
export type Overlay = "matches" | "cart" | "checkout" | "tickets" | null;

export interface AppState {
  lang: Lang;
  lighting: Lighting;
  roofVisible: boolean;
  mode: ViewMode;
  sectorId: string | null;
  seatId: string | null;
  hoveredSector: string | null;
  hoveredSeat: string | null;
  flying: boolean;
  ready: boolean;
  /** сколько раз браузер отключал 3D (нехватка памяти видеокарты); после двух — сообщение вместо сцены */
  glLost: number;
  sectorPanelOpen: boolean;
  quality: Quality;
  /** верхняя граница качества для этого устройства */
  maxQuality: Quality;
  /** выбранный матч (режим покупки билетов); null — просто осмотр стадиона */
  matchId: string | null;
  overlay: Overlay;
  /** выбранный ряд в панели выбора мест */
  pickRow: number | null;
}

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem("kaisar-arena-prefs") || "{}") as Partial<AppState>;
  } catch {
    return {};
  }
})();

let state: AppState = {
  lang: saved.lang ?? "kk",
  lighting: saved.lighting ?? "sunset",
  roofVisible: true,
  mode: "overview",
  sectorId: null,
  seatId: null,
  hoveredSector: null,
  hoveredSeat: null,
  flying: false,
  ready: false,
  glLost: 0,
  sectorPanelOpen: false,
  quality: initialQuality(),
  maxQuality: initialQuality(),
  matchId: null,
  overlay: null,
  pickRow: null,
};

function initialQuality(): Quality {
  if (typeof window === "undefined") return "medium";
  const q = new URLSearchParams(location.search).get("q");
  if (q === "high" || q === "medium" || q === "low") return q;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (coarse || small) return cores >= 8 ? "medium" : "low";
  return "high";
}
const listeners = new Set<() => void>();

export const store = {
  get: () => state,
  set(patch: Partial<AppState>) {
    state = { ...state, ...patch };
    if ("lang" in patch || "lighting" in patch) {
      try {
        localStorage.setItem("kaisar-arena-prefs", JSON.stringify({ lang: state.lang, lighting: state.lighting }));
      } catch {
        /* приватный режим браузера */
      }
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(state));
}

export const actions = {
  overview: () => store.set({ mode: "overview", sectorId: null, seatId: null }),
  selectSector: (id: string) => store.set({ mode: "sector", sectorId: id, seatId: null, sectorPanelOpen: false, pickRow: null }),
  /** выбор кресла сразу переносит камеру на уровень глаз зрителя */
  selectSeat: (seatId: string, sectorId: string) =>
    store.set({ mode: "seat", sectorId, seatId, hoveredSeat: null, hoveredSector: null, sectorPanelOpen: false, pickRow: Number(seatId.slice(-6, -4)) || null }),
  backToSector: () => state.sectorId && store.set({ mode: "sector" }),
  /** выбрать матч: дальше покупатель выбирает сектор, ряд и место на 3D-модели */
  chooseMatch: (matchId: string) => store.set({ matchId, overlay: null, sectorPanelOpen: state.mode === "overview" }),
  open: (overlay: Overlay) => store.set({ overlay, sectorPanelOpen: false }),
  close: () => store.set({ overlay: null }),
};
