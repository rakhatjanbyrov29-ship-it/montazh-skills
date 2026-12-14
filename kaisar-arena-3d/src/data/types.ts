// Типы данных отделены от 3D-геометрии и интерфейса.
// Всё, что здесь описано, в будущем будет приходить из Supabase и редактироваться в админ-панели.

export type StandId = "A" | "B" | "C" | "D";
export type Vec3 = [number, number, number];

/** Назначение сектора (для фан-зон, цен и рекомендаций). */
export type SectorZone = "general" | "main" | "home-fans" | "away-fans";

export interface SectorConfig {
  /** Уникальный код сектора, например "A3" */
  id: string;
  stand: StandId;
  /** Порядковый номер на трибуне (1..N) слева направо, если смотреть с поля */
  index: number;
  rows: number;
  seatsPerRow: number;
  zone: SectorZone;
  /** Ряды, отданные под прессу (1-based), необязательно */
  pressRows?: number[];
}

/** Геометрия трибуны: как ряды поднимаются и где стоят. Метры. */
export interface StandGeometry {
  stand: StandId;
  /** Расстояние от центра поля до переднего края первого ряда */
  front: number;
  /** Высота первого ряда над уровнем поля */
  firstRowHeight: number;
  rowDepth: number;
  rowRise: number;
  seatWidth: number;
  aisleWidth: number;
  /** Нумерация секторов идёт в обратную сторону вдоль трибуны (геометрия не меняется) */
  reverseNumbering?: boolean;
}

export interface SeatPalette {
  /** Реальные цвета кресел по фотографиям стадиона */
  colors: { id: string; hex: string; weight: number }[];
}

export interface StadiumConfig {
  name: string;
  city: string;
  capacity: number;
  /** true — демонстрационная схема, не официальная */
  isDemo: boolean;
  sectors: SectorConfig[];
  stands: StandGeometry[];
  palette: SeatPalette;
}

/** Статус места на конкретный матч. selected — место в корзине покупателя. */
export type SeatStatus = "free" | "selected" | "reserved" | "sold" | "blocked";

export interface Seat {
  /** Уникальный ID, например "A3-R05-S12" */
  id: string;
  sectorId: string;
  stand: StandId;
  row: number;
  number: number;
  /** Индекс внутри сектора (для InstancedMesh) */
  index: number;
  /** Точка пола под креслом */
  position: Vec3;
  rotationY: number;
  /** Точка глаз сидящего зрителя */
  eye: Vec3;
  color: string;
  isPress: boolean;
}

/** Задел на будущее: цена конкретного места на матч. */
export interface SeatPrice {
  matchId: string;
  seatId: string;
  price: number;
  currency: "KZT";
}

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
}

export interface Player {
  id: string;
  name: string;
  number: number;
  position: "GK" | "DF" | "MF" | "FW";
  photoUrl?: string;
}
