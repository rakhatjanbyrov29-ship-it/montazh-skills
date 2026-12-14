import { STADIUM_CONFIG } from "../data/stadium.config";
import type { SeatStatus, StadiumConfig } from "../data/types";

/**
 * Единая точка доступа к данным. Сейчас — локальная демо-реализация.
 * На следующем этапе сюда добавится SupabaseDataSource (таблицы sectors, seats,
 * seat_prices, bookings с RLS — см. docs/ARCHITECTURE.md и supabase/schema.sql),
 * а интерфейс и 3D-сцена менять не придётся.
 */
export interface StadiumDataSource {
  getConfig(): Promise<StadiumConfig>;
  getSeatStatuses(matchId: string): Promise<Record<string, SeatStatus>>;
}

export class LocalDemoDataSource implements StadiumDataSource {
  async getConfig() {
    return STADIUM_CONFIG;
  }
  async getSeatStatuses() {
    return {} as Record<string, SeatStatus>; // все места свободны (демо)
  }
}

export const dataSource: StadiumDataSource = new LocalDemoDataSource();
