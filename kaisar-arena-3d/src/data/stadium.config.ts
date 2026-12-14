import type { SectorConfig, StadiumConfig, StandGeometry } from "./types";

/**
 * ДЕМОНСТРАЦИОННАЯ конфигурация. Это не официальная схема стадиона:
 * точное распределение мест по секторам и рядам пока неизвестно.
 * Меняйте числа здесь (позже — в админ-панели), геометрия пересчитается сама.
 *
 * 20 секторов:
 * A1–A5: длинная трибуна, B1–B5: противоположная (главная, с ложей прессы),
 * C1–C5: за воротами, фан-зона ФК «Кайсар», D1–D5: за другими воротами, гостевая фан-зона.
 * Итого: 5·20·38 + 5·20·38 + 5·17·20 + 5·17·20 = 3 800 + 3 800 + 1 700 + 1 700 = 11 000.
 */
const make = (stand: SectorConfig["stand"], count: number, rows: number, seatsPerRow: number, zone: SectorConfig["zone"]): SectorConfig[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${stand}${i + 1}`, stand, index: i + 1, rows, seatsPerRow, zone }));

const sectors: SectorConfig[] = [
  ...make("A", 5, 20, 38, "general"),
  ...make("B", 5, 20, 38, "main").map((s) => (s.index === 3 ? { ...s, pressRows: [18, 19, 20] } : s)),
  ...make("C", 5, 17, 20, "home-fans"),
  ...make("D", 5, 17, 20, "away-fans"),
];

const stands: StandGeometry[] = [
  { stand: "A", front: 42, firstRowHeight: 1.6, rowDepth: 0.85, rowRise: 0.45, seatWidth: 0.5, aisleWidth: 1.2 },
  { stand: "B", front: 42, firstRowHeight: 1.6, rowDepth: 0.85, rowRise: 0.45, seatWidth: 0.5, aisleWidth: 1.2 },
  { stand: "C", front: 61.5, firstRowHeight: 1.6, rowDepth: 0.85, rowRise: 0.42, seatWidth: 0.5, aisleWidth: 1.2, reverseNumbering: true },
  { stand: "D", front: 61.5, firstRowHeight: 1.6, rowDepth: 0.85, rowRise: 0.42, seatWidth: 0.5, aisleWidth: 1.2 },
];

export const STADIUM_CONFIG: StadiumConfig = {
  name: "Kaisar Arena",
  city: "Қызылорда",
  capacity: 11000,
  isDemo: true,
  sectors,
  stands,
  palette: {
    colors: [
      { id: "blue", hex: "#2f8fd8", weight: 0.3 },
      { id: "yellow", hex: "#f2c21b", weight: 0.3 },
      { id: "white", hex: "#eef0f2", weight: 0.2 },
      { id: "grey", hex: "#9aa1a8", weight: 0.2 },
    ],
  },
};
