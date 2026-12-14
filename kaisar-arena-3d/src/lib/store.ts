import { useSyncExternalStore } from "react";

export type Lang = "kk" | "ru" | "en";
export type Lighting = "day" | "sunset" | "night";
export type ViewMode = "overview" | "sector" | "seat";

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
  sectorPanelOpen: boolean;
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
  sectorPanelOpen: false,
};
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
  selectSector: (id: string) => store.set({ mode: "sector", sectorId: id, seatId: null, sectorPanelOpen: false }),
  /** выбор кресла сразу переносит камеру на уровень глаз зрителя */
  selectSeat: (seatId: string, sectorId: string) => store.set({ mode: "seat", sectorId, seatId, hoveredSeat: null, hoveredSector: null, sectorPanelOpen: false }),
  backToSector: () => state.sectorId && store.set({ mode: "sector" }),
};
