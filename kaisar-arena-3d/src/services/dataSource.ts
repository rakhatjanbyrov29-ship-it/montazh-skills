import { STADIUM_CONFIG } from "../data/stadium.config";
import type { SeatStatus, StadiumConfig } from "../data/types";
import { MATCHES, type DemoMatch } from "../tickets/data";
import { seatStatus } from "../tickets/store";
import { buildLayout, type StadiumLayout } from "../scene/layout";

let layout: StadiumLayout | null = null;
const LAYOUT_FOR_DATA = () => (layout ??= buildLayout(STADIUM_CONFIG));

/**
 * Единая точка доступа к данным. Сейчас — локальная демо-реализация.
 * На следующем этапе сюда добавится SupabaseDataSource (таблицы sectors, seats,
 * seat_prices, bookings с RLS — см. docs/ARCHITECTURE.md и supabase/schema.sql),
 * а интерфейс и 3D-сцена менять не придётся.
 */
export interface StadiumDataSource {
  getConfig(): Promise<StadiumConfig>;
  getMatches(): Promise<DemoMatch[]>;
  getSeatStatuses(matchId: string): Promise<Record<string, SeatStatus>>;
}

export class LocalDemoDataSource implements StadiumDataSource {
  async getConfig() {
    return STADIUM_CONFIG;
  }
  async getMatches() {
    return MATCHES; // тестовые матчи
  }
  async getSeatStatuses(matchId: string) {
    const out: Record<string, SeatStatus> = {};
    for (const seat of LAYOUT_FOR_DATA().seatById.values()) out[seat.id] = seatStatus(matchId, seat);
    return out;
  }
}

export const dataSource: StadiumDataSource = new LocalDemoDataSource();
