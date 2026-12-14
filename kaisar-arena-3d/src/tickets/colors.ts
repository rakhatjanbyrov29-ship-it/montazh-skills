import type { SeatStatus } from "../data/types";

/** Цвета статусов на 3D-модели и в схеме. Свободные места показываются настоящим цветом кресла. */
export const STATUS_COLOR: Record<Exclude<SeatStatus, "free">, string> = {
  selected: "#22c55e",
  reserved: "#7b68d9",
  sold: "#454a52",
  blocked: "#454a52",
};
