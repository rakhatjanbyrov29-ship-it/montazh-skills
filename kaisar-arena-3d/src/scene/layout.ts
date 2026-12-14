import * as THREE from "three";
import type { Seat, SectorConfig, StadiumConfig, StandGeometry, StandId, Vec3 } from "../data/types";

// Габариты (метры). Поле 105×68, центр поля в (0,0,0), ось X — вдоль поля.
export const FIELD = { length: 105, width: 68 };
/** Внешний овал фасада */
export const SHELL = { a: 100, b: 80, height: 16 };
/** Прямоугольный проём крыши над полем */
export const ROOF_OPENING = { x: 63, z: 43 };
export const ROOF = { innerY: 21.5, drop: 5 };

/** Направление «от поля в трибуну» для каждой стороны. */
export const STAND_DIR: Record<StandId, Vec3> = {
  A: [0, 0, 1],
  B: [0, 0, -1],
  C: [-1, 0, 0],
  D: [1, 0, 0],
};

const UP = new THREE.Vector3(0, 1, 0);

export interface SectorLayout {
  config: SectorConfig;
  geom: StandGeometry;
  /** базис: d — в трибуну, t — вдоль трибуны (вправо, если смотреть с поля) */
  d: THREE.Vector3;
  t: THREE.Vector3;
  /** левый передний нижний угол сектора на уровне поля */
  origin: THREE.Vector3;
  width: number;
  depth: number;
  topY: number;
  /** центр сектора (середина рядов) */
  center: THREE.Vector3;
  /** середина переднего края */
  frontCenter: THREE.Vector3;
  seats: Seat[];
}

export interface StadiumLayout {
  sectors: SectorLayout[];
  byId: Map<string, SectorLayout>;
  seatById: Map<string, Seat>;
  totalSeats: number;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const sectorWidth = (s: SectorConfig, g: StandGeometry) => s.seatsPerRow * g.seatWidth + g.aisleWidth;

/** Высота крыши в точке (x, z): та же формула, что и в геометрии крыши. */
export function roofYAt(x: number, z: number) {
  const th = Math.atan2(z, x);
  const c = Math.cos(th), s = Math.sin(th);
  const kin = Math.min(ROOF_OPENING.x / Math.max(Math.abs(c), 1e-6), ROOF_OPENING.z / Math.max(Math.abs(s), 1e-6));
  const kout = 1 / Math.sqrt((c / SHELL.a) ** 2 + (s / SHELL.b) ** 2);
  const t = THREE.MathUtils.clamp((Math.hypot(x, z) - kin) / (kout - kin), 0, 1);
  return roofProfile(t);
}
export const roofProfile = (t: number) => ROOF.innerY - ROOF.drop * Math.pow(t, 2.4);

export function buildLayout(cfg: StadiumConfig): StadiumLayout {
  const rnd = mulberry32(1968);
  const pal = cfg.palette.colors;
  const wsum = pal.reduce((a, c) => a + c.weight, 0);
  const pick = () => {
    let r = rnd() * wsum;
    for (const c of pal) if ((r -= c.weight) <= 0) return c.hex;
    return pal[0].hex;
  };

  const sectors: SectorLayout[] = [];
  const seatById = new Map<string, Seat>();

  for (const stand of ["A", "B", "C", "D"] as StandId[]) {
    const geom = cfg.stands.find((g) => g.stand === stand)!;
    const sorted = cfg.sectors.filter((s) => s.stand === stand).sort((a, b) => a.index - b.index);
    // list — порядок размещения вдоль трибуны (слева направо, если смотреть с поля)
    const list = geom.reverseNumbering ? sorted.reverse() : sorted;
    const d = new THREE.Vector3(...STAND_DIR[stand]);
    const t = new THREE.Vector3().crossVectors(d, UP);
    const total = list.reduce((a, s) => a + sectorWidth(s, geom), 0);
    let u = -total / 2;
    for (const sc of list) {
      const width = sectorWidth(sc, geom);
      const depth = sc.rows * geom.rowDepth;
      const origin = d.clone().multiplyScalar(geom.front).addScaledVector(t, u);
      const seats: Seat[] = [];
      const rotationY = Math.atan2(-d.x, -d.z);
      for (let r = 0; r < sc.rows; r++) {
        const v = r * geom.rowDepth + geom.rowDepth * 0.58;
        const y = geom.firstRowHeight + r * geom.rowRise;
        for (let i = 0; i < sc.seatsPerRow; i++) {
          const along = geom.aisleWidth / 2 + (i + 0.5) * geom.seatWidth;
          const p = origin.clone().addScaledVector(t, along).addScaledVector(d, v);
          p.y = y;
          const eye = p.clone().addScaledVector(d, -0.12);
          eye.y += 1.18;
          const seat: Seat = {
            id: `${sc.id}-R${String(r + 1).padStart(2, "0")}-S${String(i + 1).padStart(2, "0")}`,
            sectorId: sc.id,
            stand,
            row: r + 1,
            number: i + 1,
            index: seats.length,
            position: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)],
            rotationY,
            eye: [eye.x, eye.y, eye.z],
            color: pick(),
            isPress: !!sc.pressRows?.includes(r + 1),
          };
          seats.push(seat);
          seatById.set(seat.id, seat);
        }
      }
      const topY = geom.firstRowHeight + (sc.rows - 1) * geom.rowRise;
      const center = origin.clone().addScaledVector(t, width / 2).addScaledVector(d, depth / 2);
      center.y = (geom.firstRowHeight + topY) / 2;
      const frontCenter = origin.clone().addScaledVector(t, width / 2);
      frontCenter.y = geom.firstRowHeight;
      sectors.push({ config: sc, geom, d, t, origin, width, depth, topY, center, frontCenter, seats });
      u += width;
    }
  }
  const totalSeats = sectors.reduce((a, s) => a + s.seats.length, 0);
  return { sectors, byId: new Map(sectors.map((s) => [s.config.id, s])), seatById, totalSeats };
}
