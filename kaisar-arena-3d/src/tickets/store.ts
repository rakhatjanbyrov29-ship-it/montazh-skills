/**
 * Корзина, бронь и заказы (демо). Хранятся только в браузере (localStorage).
 * Реальной оплаты нет. Позже: Supabase (bookings с уникальным ключом match_id+seat_id).
 */
import { useSyncExternalStore } from "react";
import type { Seat, SeatStatus } from "../data/types";
import { baseCodeOf, matchById, sectorById, seatPrice } from "./data";

export const HOLD_MS = 10 * 60 * 1000;
export const MAX_PER_MATCH = 6;

export interface CartItem {
  matchId: string;
  seatId: string;
  sectorId: string;
  row: number;
  number: number;
  price: number;
}
export interface Buyer {
  name: string;
  phone: string;
  email: string;
}
export interface Order {
  id: string;
  createdAt: number;
  buyer: Buyer;
  items: CartItem[];
  total: number;
}
export interface TicketState {
  cart: CartItem[];
  holdUntil: number | null;
  orders: Order[];
  /** номер версии: 3D-сцена перекрашивает кресла, когда он меняется */
  rev: number;
  toast: { text: string; kind: "ok" | "warn"; id: number } | null;
}

const KEY = "kaisar-tickets-v1";
const loaded = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<TicketState>;
    const alive = raw.holdUntil && raw.holdUntil > Date.now();
    return { cart: alive ? raw.cart ?? [] : [], holdUntil: alive ? raw.holdUntil! : null, orders: raw.orders ?? [] };
  } catch {
    return { cart: [], holdUntil: null, orders: [] };
  }
})();

let state: TicketState = { ...loaded, rev: 0, toast: null };
const listeners = new Set<() => void>();
let mine = new Map<string, string>(); // `${matchId}|${seatId}` -> orderId
let inCart = new Set<string>();
const reindex = () => {
  mine = new Map(state.orders.flatMap((o) => o.items.map((i) => [`${i.matchId}|${i.seatId}`, o.id] as const)));
  inCart = new Set(state.cart.map((i) => `${i.matchId}|${i.seatId}`));
};
reindex();

function set(patch: Partial<TicketState>, bump = true) {
  state = { ...state, ...patch, rev: bump ? state.rev + 1 : state.rev };
  if (bump) {
    reindex();
    try {
      localStorage.setItem(KEY, JSON.stringify({ cart: state.cart, holdUntil: state.holdUntil, orders: state.orders }));
    } catch {
      /* приватный режим */
    }
  }
  listeners.forEach((l) => l());
}

export const tickets = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
export function useTickets<T>(sel: (s: TicketState) => T): T {
  return useSyncExternalStore(tickets.subscribe, () => sel(state));
}

let toastId = 0;
export const toast = (text: string, kind: "ok" | "warn" = "ok") => set({ toast: { text, kind, id: ++toastId } }, false);

/** Статус места на выбранный матч: свободно / выбрано (в корзине) / забронировано / продано. */
export function seatStatus(matchId: string, seat: Seat): SeatStatus {
  const k = `${matchId}|${seat.id}`;
  if (mine.has(k)) return "sold";
  if (inCart.has(k)) return "selected";
  const m = matchById.get(matchId);
  if (!m) return "free";
  const c = baseCodeOf(m, seat);
  return c === 2 ? "sold" : c === 1 ? "reserved" : "free";
}
export const isMine = (matchId: string, seatId: string) => mine.has(`${matchId}|${seatId}`);

export function priceOf(matchId: string, seat: Seat) {
  return seatPrice(matchById.get(matchId)!, sectorById(seat.sectorId), seat.row);
}

export type CartError = "taken" | "limit" | null;

export const cartActions = {
  add(matchId: string, seat: Seat): CartError {
    if (seatStatus(matchId, seat) !== "free") return "taken";
    if (state.cart.filter((i) => i.matchId === matchId).length >= MAX_PER_MATCH) return "limit";
    const item: CartItem = { matchId, seatId: seat.id, sectorId: seat.sectorId, row: seat.row, number: seat.number, price: priceOf(matchId, seat) };
    set({ cart: [...state.cart, item], holdUntil: state.holdUntil ?? Date.now() + HOLD_MS });
    return null;
  },
  remove(matchId: string, seatId: string) {
    const cart = state.cart.filter((i) => !(i.matchId === matchId && i.seatId === seatId));
    set({ cart, holdUntil: cart.length ? state.holdUntil : null });
  },
  clear() {
    set({ cart: [], holdUntil: null });
  },
  /** Демо-оплата: создаёт заказ, места становятся «продано». */
  checkout(buyer: Buyer): Order {
    const id = "KA-" + Date.now().toString(36).toUpperCase().slice(-6);
    const order: Order = { id, createdAt: Date.now(), buyer, items: state.cart, total: state.cart.reduce((a, i) => a + i.price, 0) };
    set({ orders: [order, ...state.orders], cart: [], holdUntil: null });
    return order;
  },
};

/** Текст QR-кода тестового билета. Только латиница и цифры, помечен как недействительный. */
export const qrPayload = (o: Order, i: CartItem) => `KAISAR-ARENA-DEMO|NOT-VALID|${o.id}|${i.matchId}|${i.seatId}`;
