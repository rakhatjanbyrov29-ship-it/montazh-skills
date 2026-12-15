/**
 * Стадионное кресло, смоделированное кодом (готовых моделей с подходящей лицензией нет).
 * Как у настоящих откидных кресел: формованная спинка-«ковш» с поясничным изгибом
 * и утолщённой верхней кромкой, откидное сиденье с завальцованной передней кромкой
 * (в сложенном положении), литые боковые кронштейны, ось и опорная плита.
 * Три уровня детализации: HI (вблизи), MID, LO (вдали). Кресло смотрит в +Z (к полю).
 */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

type Surf = (x: number, y: number) => THREE.Vector3;

/** квадрат [-1,1]² → «сквиркл» (прямоугольник со скруглёнными углами) */
function squircle(u: number, v: number, p = 4.5) {
  const m = Math.max(Math.abs(u), Math.abs(v));
  if (m < 1e-6) return [0, 0];
  const r = Math.pow(Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p), 1 / p);
  return [(u * m) / r, (v * m) / r];
}

/**
 * Оболочка заданной толщины со скруглённой кромкой.
 * surf(x,y) — лицевая поверхность, x,y ∈ [-1,1] (после «сквиркла»); thick(x,y) — толщина.
 */
function shell(surf: Surf, nu: number, nv: number, thick: (x: number, y: number) => number, rim = 3, round = 4.5) {
  const front: THREE.Vector3[] = [];
  const nrm: THREE.Vector3[] = [];
  const uvs: number[][] = [];
  const e = 1e-3;
  const at = (i: number, j: number) => {
    const [x, y] = squircle((i / nu) * 2 - 1, (j / nv) * 2 - 1, round);
    return { x, y };
  };
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const { x, y } = at(i, j);
      const p = surf(x, y);
      const du = surf(x + e, y).sub(surf(x - e, y));
      const dv = surf(x, y + e).sub(surf(x, y - e));
      front.push(p);
      nrm.push(new THREE.Vector3().crossVectors(du, dv).normalize());
      uvs.push([(x + 1) / 2, (y + 1) / 2]);
    }
  const idx = (i: number, j: number) => j * (nu + 1) + i;
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: number[], ub: number[], uc: number[]) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uv.push(...ua, ...ub, ...uc);
  };
  const back = front.map((p, k) => {
    const { x, y } = { x: uvs[k][0] * 2 - 1, y: uvs[k][1] * 2 - 1 };
    return p.clone().addScaledVector(nrm[k], -thick(x, y));
  });
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
      tri(front[a], front[b], front[c], uvs[a], uvs[b], uvs[c]);
      tri(front[a], front[c], front[d], uvs[a], uvs[c], uvs[d]);
      tri(back[a], back[c], back[b], uvs[a], uvs[c], uvs[b]);
      tri(back[a], back[d], back[c], uvs[a], uvs[d], uvs[c]);
    }
  // кромка: полукруг от лицевой поверхности к тыльной, выпуклый наружу
  const ring: number[] = [];
  for (let i = 0; i < nu; i++) ring.push(idx(i, 0));
  for (let j = 0; j < nv; j++) ring.push(idx(nu, j));
  for (let i = nu; i > 0; i--) ring.push(idx(i, nv));
  for (let j = nv; j > 0; j--) ring.push(idx(0, j));
  const centroid = front.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / front.length);
  const rimPts = ring.map((k) => {
    const f = front[k], b = back[k], n = nrm[k];
    const mid = f.clone().add(b).multiplyScalar(0.5);
    const out = mid.clone().sub(centroid);
    out.addScaledVector(n, -out.dot(n)).normalize();
    const h = f.distanceTo(b) / 2;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= rim; s++) {
      const a = (s / rim) * Math.PI;
      pts.push(mid.clone().addScaledVector(n, Math.cos(a) * h).addScaledVector(out, Math.sin(a) * h * 0.9));
    }
    return pts;
  });
  for (let k = 0; k < ring.length; k++) {
    const A = rimPts[k], B = rimPts[(k + 1) % ring.length];
    const ua = uvs[ring[k]], ub = uvs[ring[(k + 1) % ring.length]];
    for (let s = 0; s < rim; s++) {
      tri(A[s], A[s + 1], B[s + 1], ua, ua, ub);
      tri(A[s], B[s + 1], B[s], ua, ub, ub);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const m = mergeVertices(g, 1e-5);
  m.computeVertexNormals();
  return m;
}

const SEAT = {
  backW: 0.45,
  backH: 0.4,
  backTilt: 0.2, // наклон спинки назад, рад
  panW: 0.44,
  panD: 0.4,
  pivot: new THREE.Vector3(0, 0.43, -0.07),
  fold: 1.18, // сиденье сложено почти вертикально, рад
};

/** Спинка: горизонтальный «ковш», поясничный выступ, отогнутый назад верх. */
function backrest(nu: number, nv: number, rim: number) {
  const W = SEAT.backW, H = SEAT.backH;
  const g = shell(
    (x, y) => {
      const yn = (y + 1) / 2; // 0 низ .. 1 верх
      const X = (x * W) / 2;
      let Z = (X * X) / (2 * 0.5); // края спинки выходят вперёд
      Z += 0.028 * Math.exp(-(((yn - 0.32) / 0.26) ** 2)); // поясница
      Z -= 0.045 * yn * yn; // верх отогнут назад
      return new THREE.Vector3(X, yn * H, Z);
    },
    nu,
    nv,
    (_x, y) => 0.018 + 0.016 * THREE.MathUtils.smoothstep((y + 1) / 2, 0.82, 1), // утолщённая верхняя кромка
    rim,
  );
  g.rotateX(-SEAT.backTilt);
  g.translate(0, 0.5, -0.2);
  return g;
}

/** Сиденье: лёгкая чаша, завальцованная передняя кромка; сложено вокруг оси. */
function seatPan(nu: number, nv: number, rim: number) {
  const W = SEAT.panW, D = SEAT.panD;
  const g = shell(
    (x, y) => {
      const yn = (y + 1) / 2; // 0 у оси .. 1 передняя кромка
      const X = (x * W) / 2;
      let Y = -0.018 * (1 - x * x) * Math.sin(yn * Math.PI); // чаша
      Y -= 0.05 * Math.max(0, (yn - 0.82) / 0.18) ** 2; // передняя кромка загнута вниз
      Y += 0.012 * Math.abs(x) ** 3; // боковые бортики
      return new THREE.Vector3(X, Y, yn * D);
    },
    nu,
    nv,
    () => 0.026,
    rim,
    5,
  );
  g.rotateX(-SEAT.fold);
  g.translate(SEAT.pivot.x, SEAT.pivot.y, SEAT.pivot.z);
  return g;
}

/** Литой боковой кронштейн: опорная лапа, ступица оси, упор спинки. */
function bracket(curve: number, side: number) {
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0);
  s.lineTo(-0.02, 0);
  s.quadraticCurveTo(-0.04, 0.2, -0.035, 0.4);
  s.absarc(-0.07, 0.43, 0.04, 0.2, Math.PI * 0.9, false);
  s.lineTo(-0.165, 0.5);
  s.lineTo(-0.2, 0.56);
  s.lineTo(-0.235, 0.53);
  s.quadraticCurveTo(-0.15, 0.36, -0.17, 0.05);
  s.lineTo(-0.2, 0.04);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: curve });
  // профиль лежит в плоскости XY: X — глубина. Поворачиваем, чтобы глубина шла по Z
  g.rotateY(-Math.PI / 2);
  g.translate(side * 0.238 + 0.007, 0, 0);
  return g;
}

function strip(g: THREE.BufferGeometry) {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (!["position", "normal", "uv"].includes(k)) o.deleteAttribute(k);
  if (!o.attributes.uv) o.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((o.attributes.position.count * 2) | 0), 2));
  return o;
}

function metal(curve: number, radial: number) {
  const axle = new THREE.CylinderGeometry(0.012, 0.012, 0.47, radial);
  axle.rotateZ(Math.PI / 2);
  axle.translate(0, SEAT.pivot.y, SEAT.pivot.z);
  const plate = new THREE.BoxGeometry(0.05, 0.008, 0.2);
  const pl = plate.clone().translate(0.238, 0.004, -0.11);
  const pr = plate.clone().translate(-0.238, 0.004, -0.11);
  const parts = [bracket(curve, 1), bracket(curve, -1), axle, pl, pr];
  // болты опорной плиты
  if (radial > 6)
    for (const sx of [-1, 1])
      for (const z of [-0.17, -0.05]) {
        const b = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
        b.translate(sx * 0.238, 0.012, z);
        parts.push(b);
      }
  return mergeGeometries(parts.map(strip))!;
}

export interface SeatLOD {
  plastic: THREE.BufferGeometry;
  metal: THREE.BufferGeometry | null;
}

export function buildSeatLODs(): { hi: SeatLOD; mid: SeatLOD; lo: SeatLOD } {
  const hi = { plastic: mergeGeometries([backrest(12, 9, 3), seatPan(10, 7, 3)].map(strip))!, metal: metal(4, 8) };
  const mid = { plastic: mergeGeometries([backrest(7, 5, 2), seatPan(6, 4, 2)].map(strip))!, metal: metal(2, 5) };
  // дальний план: спинка и сиденье — изогнутые пластины без кромки
  const loBack = new THREE.BoxGeometry(SEAT.backW, SEAT.backH, 0.03, 4, 1, 1);
  const bp = loBack.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) + bp.getX(i) ** 2);
  loBack.computeVertexNormals();
  loBack.translate(0, SEAT.backH / 2, 0);
  loBack.rotateX(-SEAT.backTilt);
  loBack.translate(0, 0.5, -0.18);
  const loPan = new THREE.BoxGeometry(SEAT.panW, 0.03, SEAT.panD);
  loPan.translate(0, 0, SEAT.panD / 2);
  loPan.rotateX(-SEAT.fold);
  loPan.translate(SEAT.pivot.x, SEAT.pivot.y, SEAT.pivot.z);
  const lo = { plastic: mergeGeometries([loBack, loPan].map(strip))!, metal: null };
  for (const l of [hi, mid, lo]) {
    l.plastic.computeBoundingSphere();
    l.metal?.computeBoundingSphere();
  }
  return { hi, mid, lo };
}

export const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
