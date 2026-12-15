/**
 * Чистые функции маршрутов камеры (без React): позы обзора, сектора и места и «лестница»,
 * по которой камера облетает геометрию. Вынесены отдельно, чтобы их можно было проверить расчётом.
 */
import * as THREE from "three";
import type { AppState } from "../lib/store";
import type { Seat } from "../data/types";
import type { SectorLayout, StadiumLayout } from "./layout";

export type V = THREE.Vector3;
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const OVERVIEW = { pos: v3(175, 120, 205), target: v3(0, 4, 0) };
/** Безопасный объём над полем внутри проёма крыши */
export const SAFE = { x: 56, z: 36, roof: 24 };
export const SKY_Y = 95;

export interface Pose { pos: V; target: V; ladder: V[] }

export function sectorPose(s: SectorLayout): Pose {
  const pos = s.frontCenter.clone().addScaledVector(s.d, -46);
  pos.y = 25;
  pos.x = THREE.MathUtils.clamp(pos.x, -SAFE.x + 4, SAFE.x - 4);
  pos.z = THREE.MathUtils.clamp(pos.z, -SAFE.z + 4, SAFE.z - 4);
  return { pos, target: s.center.clone(), ladder: [pos, pos.clone().setY(SKY_Y)] };
}

export function seatPose(seat: Seat, s: SectorLayout): Pose {
  const eye = v3(...seat.eye);
  // взгляд: вперёд-перпендикулярно трибуне, с наклоном к центру поля
  const straight = eye.clone().addScaledVector(s.d, -38).setY(0);
  const target = straight.lerp(v3(0, 0, 0), 0.45);
  target.y = 0.5;
  const front = s.frontCenter.clone().addScaledVector(s.d, -5);
  front.addScaledVector(s.t, (eye.clone().sub(s.frontCenter).dot(s.t)) * 0.8);
  front.y = s.geom.firstRowHeight + 3;
  const sp = sectorPose(s);
  return { pos: eye, target, ladder: [eye, front, ...sp.ladder] };
}

/** На узком (вертикальном) экране общий вид отодвигается, чтобы стадион помещался целиком */
let ASPECT = 1.6;
export const setAspect = (a: number) => void (ASPECT = a);
const overviewPos = () => OVERVIEW.pos.clone().multiplyScalar(THREE.MathUtils.clamp(0.95 / ASPECT, 1, 2.1));

export function overviewPose(pos = overviewPos(), target = OVERVIEW.target): Pose {
  return { pos, target, ladder: [pos, pos.clone().setY(Math.max(pos.y, SKY_Y))] };
}

export function poseFor(st: Pick<AppState, "mode" | "sectorId" | "seatId">, layout: StadiumLayout, live?: { pos: V; target: V }): Pose {
  const s = st.sectorId ? layout.byId.get(st.sectorId) : undefined;
  if (st.mode === "seat" && st.seatId && s) {
    const seat = layout.seatById.get(st.seatId);
    if (seat) return seatPose(seat, s);
  }
  if (st.mode !== "overview" && s) return sectorPose(s);
  return live ? overviewPose(live.pos, live.target) : overviewPose();
}

/** Маршрут без прохода сквозь геометрию: «лестница» вверх из точки A, затем вниз в точку B. */
export function route(a: Pose, b: Pose, from: V): V[] {
  const la = [from, ...a.ladder.slice(1)];
  const lb = b.ladder;
  let ia = la.length - 1, ib = lb.length - 1;
  while (ia > 0 && ib > 0 && la[ia].distanceTo(lb[ib]) < 0.5 && la[ia - 1].distanceTo(lb[ib - 1]) < 0.5) {
    ia--;
    ib--;
  }
  const pts = [...la.slice(0, ia + 1)];
  if (la[ia].distanceTo(lb[ib]) < 0.5) ib--;
  for (let k = ib; k >= 0; k--) pts.push(lb[k]);
  // убрать дубли
  return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.3);
}

