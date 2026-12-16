/**
 * Корзина, бронь и заказы. Реальной оплаты нет.
 * Демо-режим: всё хранится только в браузере (localStorage).
 * Режим Supabase (заданы VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY): места бронируются на сервере на 10 минут,
 * занятость мест синхронизируется у всех зрителей в реальном времени, заказы и билеты хранятся в базе.
 */
import { useSyncExternalStore } from "react";
import type { Seat, SeatStatus } from "../data/types";
import { STADIUM_CONFIG } from "../data/stadium.config";
import { store as app } from "../lib/store";
import * as remote from "../services/remote";
import { tr } from "../i18n";
import { applyCatalog, baseCodeOf, matchById, matchFreeCount, sectorById, seatPrice, type DemoMatch } from "./data";

/** true — работаем через Supabase */
export const REMOTE = remote.remoteEnabled;

export const HOLD_MS = 10 * 60 * 1000;
export const MAX_PER_MATCH = 6;

export interface CartItem {
  matchId: string;
  seatId: string;
  sectorId: string;
  row: number;
  number: number;
  price: number;
  /** QR-токен билета из базы (режим Supabase) */
  qr?: string;
  /** номер билета T-XXXXXXXXXX (режим Supabase) */
  code?: string;
  /** билет уже прошёл контроль на входе */
  used?: boolean;
}
export interface Buyer {
  name: string;
  phone: string;
  email: string;
}
export interface Order {
  /** номер заказа для людей, например KA-1A2B3C4D */
  id: string;
  /** id заказа в базе (режим Supabase) */
  uuid?: string;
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
    const alive = !REMOTE && raw.holdUntil && raw.holdUntil > Date.now(); // в режиме Supabase корзину восстанавливает сервер
    return { cart: alive ? raw.cart ?? [] : [], holdUntil: alive ? raw.holdUntil! : null, orders: REMOTE ? [] : raw.orders ?? [] };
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
  if (REMOTE) {
    if (seat.isPress) return "reserved";
    const l = locks.get(matchId)?.get(seat.id);
    if (!l) return "free";
    if (l.status === "sold") return "sold";
    return l.status === "blocked" || (l.expiresAt ?? 0) > Date.now() ? "reserved" : "free";
  }
  const m = matchById.get(matchId);
  if (!m) return "free";
  const c = baseCodeOf(m, seat);
  return c === 2 ? "sold" : c === 1 ? "reserved" : "free";
}
export const isMine = (matchId: string, seatId: string) => mine.has(`${matchId}|${seatId}`);

export function priceOf(matchId: string, seat: Seat) {
  return seatPrice(matchById.get(matchId)!, sectorById(seat.sectorId), seat.row);
}

export type CartError = "taken" | "limit" | "busy" | "closed" | "auth" | "network" | null;
const asCartError = (e: unknown): CartError => {
  const r = remote.toRemoteError(e);
  return r === "expired" ? "taken" : r;
};

export const cartActions = {
  /** Демо — сразу; Supabase — после ответа сервера (место бронируется на 10 минут). */
  add(matchId: string, seat: Seat): CartError | Promise<CartError> {
    if (seatStatus(matchId, seat) !== "free") return "taken";
    if (state.cart.filter((i) => i.matchId === matchId).length >= MAX_PER_MATCH) return "limit";
    const item: CartItem = { matchId, seatId: seat.id, sectorId: seat.sectorId, row: seat.row, number: seat.number, price: priceOf(matchId, seat) };
    if (!REMOTE) {
      set({ cart: [...state.cart, item], holdUntil: state.holdUntil ?? Date.now() + HOLD_MS });
      return null;
    }
    return remote.hold(matchId, [seat.id]).then(
      ([h]) => {
        setLock(matchId, seat.id, { status: "held", expiresAt: h.expiresAt });
        const cart = [...state.cart.filter((i) => !(i.matchId === matchId && i.seatId === seat.id)), { ...item, price: h.price }];
        set({ cart, holdUntil: Math.min(state.holdUntil ?? Infinity, h.expiresAt) });
        return null;
      },
      async (e) => {
        const err = asCartError(e);
        if (err === "taken") await refreshLocks(matchId); // сразу показать, что место уже занято
        return err;
      },
    );
  },
  remove(matchId: string, seatId: string) {
    const cart = state.cart.filter((i) => !(i.matchId === matchId && i.seatId === seatId));
    if (REMOTE) {
      setLock(matchId, seatId, null);
      remote.release(matchId, [seatId]).catch(() => void refreshLocks(matchId));
    }
    set({ cart, holdUntil: cart.length ? state.holdUntil : null });
  },
  clear() {
    if (REMOTE && state.cart.length) {
      for (const i of state.cart) setLock(i.matchId, i.seatId, null);
      remote.release().catch(() => undefined);
    }
    set({ cart: [], holdUntil: null });
  },
  /** Тестовая оплата (без денег): создаёт заказ, места становятся «продано». */
  checkout(buyer: Buyer): Order | Promise<Order> {
    if (REMOTE) {
      return remote.checkout(buyer).then(async (orderId) => {
        await syncMine();
        const order = state.orders.find((o) => o.uuid === orderId);
        if (!order) throw new Error("network");
        return order;
      });
    }
    const id = "KA-" + Date.now().toString(36).toUpperCase().slice(-6);
    const order: Order = { id, createdAt: Date.now(), buyer, items: state.cart, total: state.cart.reduce((a, i) => a + i.price, 0) };
    set({ orders: [order, ...state.orders], cart: [], holdUntil: null });
    return order;
  },
};

/**
 * Текст QR-кода. Режим Supabase: KAISAR1:<токен> — случайные 128 бит, которые знает только база;
 * контролёр проверяет их на сервере (scan_ticket). Демо-режим: заведомо недействительный текст.
 */
export const qrPayload = (o: Order, i: CartItem) =>
  i.qr ? `KAISAR1:${i.qr}` : `KAISAR-ARENA-DEMO|NOT-VALID|${o.id}|${i.matchId}|${i.seatId}`;

/** Свободных мест на матч (для списка матчей). */
export function freeCount(m: DemoMatch) {
  if (!REMOTE) return matchFreeCount(m);
  const sellable = STADIUM_CONFIG.sectors.reduce((a, s) => a + (s.rows - (s.pressRows?.length ?? 0)) * s.seatsPerRow, 0);
  const l = locks.get(m.id);
  if (!l) return Math.max(0, sellable - (taken.get(m.id) ?? 0));
  let busy = 0;
  const now = Date.now();
  for (const v of l.values()) if (v.status !== "held" || (v.expiresAt ?? 0) > now) busy++;
  return Math.max(0, sellable - busy);
}

// ───────────────────────── режим Supabase ─────────────────────────

const locks = new Map<string, Map<string, remote.Lock>>(); // matchId -> seatId -> состояние
let taken = new Map<string, number>();
let bumpTimer: ReturnType<typeof setTimeout> | null = null;
/** Перекраска кресел не чаще ~10 раз в секунду, даже если места меняются пачками. */
const bumpSoon = () => {
  if (bumpTimer) return;
  bumpTimer = setTimeout(() => {
    bumpTimer = null;
    set({}, true);
  }, 100);
};

function setLock(matchId: string, seatId: string, l: remote.Lock | null) {
  const m = locks.get(matchId);
  if (!m) return;
  if (l) m.set(seatId, l);
  else m.delete(seatId);
}

async function refreshLocks(matchId: string) {
  try {
    locks.set(matchId, await remote.loadLocks(matchId));
    bumpSoon();
  } catch {
    toast(tr("netError"), "warn");
  }
}

const parseSeat = (id: string) => {
  const [sectorId, r, k] = id.split("-");
  return { sectorId, row: Number(r.slice(1)), number: Number(k.slice(1)) };
};

/** Мои брони и билеты с сервера: восстанавливают корзину и «Мои билеты» на любом устройстве этого входа. */
async function syncMine() {
  const [holds, tix] = await Promise.all([remote.myHolds(), remote.myTickets()]);
  const byOrder = new Map<string, Order>();
  for (const t of tix) {
    const o = byOrder.get(t.orderId) ?? { id: t.code, uuid: t.orderId, createdAt: t.createdAt, buyer: t.buyer, items: [], total: t.total };
    o.items.push({ matchId: t.matchId, seatId: t.seatId, ...parseSeat(t.seatId), price: t.price, qr: t.qr, code: t.ticketCode, used: t.status === "used" });
    byOrder.set(t.orderId, o);
  }
  const cart = holds.map((h) => ({ matchId: h.matchId, seatId: h.seatId, ...parseSeat(h.seatId), price: h.price }));
  const holdUntil = holds.length ? Math.min(...holds.map((h) => h.expiresAt)) : null;
  set({ orders: [...byOrder.values()].sort((a, b) => b.createdAt - a.createdAt), cart, holdUntil });
}

async function boot() {
  try {
    const cat = await remote.loadCatalog();
    applyCatalog(cat);
    taken = cat.taken;
    set({});
  } catch {
    toast(tr("netError"), "warn");
  }
  syncMine().catch(() => undefined);
  await remote
    .watchLocks(
      (matchId, seatId, l) => {
        if (!locks.has(matchId)) return;
        setLock(matchId, seatId, l);
        bumpSoon();
      },
      () => {
        for (const id of locks.keys()) void refreshLocks(id);
      },
    )
    .catch(() => undefined);
  // карта мест загружается для выбранного матча (и обновляется при смене матча)
  let current: string | null = null;
  const follow = () => {
    const id = app.get().matchId;
    if (id && id !== current) {
      current = id;
      if (!locks.has(id)) locks.set(id, new Map());
      void refreshLocks(id);
    }
  };
  app.subscribe(follow);
  follow();
}
if (REMOTE) void boot();
