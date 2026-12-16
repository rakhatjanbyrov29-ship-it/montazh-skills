/**
 * Детали города: балконы и оборудование на крышах, движущиеся машины с фарами,
 * световые пятна от фонарей, деревья с неровной кроной.
 */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "./textures";

const dummy = new THREE.Object3D();
const m4 = new THREE.Matrix4();

/** Материалы, яркость которых меняет освещение (день/закат/ночь). */
export const CITY_FX = {
  head: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: new THREE.Color("#fff6e0"), emissiveIntensity: 0.3, toneMapped: false, roughness: 0.2 }),
  tail: new THREE.MeshStandardMaterial({ color: "#5a0a0a", emissive: new THREE.Color("#ff2a1a"), emissiveIntensity: 0.4, toneMapped: false, roughness: 0.3 }),
  pool: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(0, 0, 0), polygonOffset: true, polygonOffsetFactor: -4 }),
};

function strip(g: THREE.BufferGeometry) {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (!["position", "normal"].includes(k)) o.deleteAttribute(k);
  return o;
}

/** Фары и фонари машины в её локальных координатах (перед машины смотрит в −z). */
export function carLightGeometries() {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => strip(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  return {
    head: mergeGeometries([box(0.38, 0.13, 0.08, 0.6, 0.7, -2.27), box(0.38, 0.13, 0.08, -0.6, 0.7, -2.27)])!,
    tail: mergeGeometries([box(0.32, 0.12, 0.08, 0.66, 0.78, 2.26), box(0.32, 0.12, 0.08, -0.66, 0.78, 2.26)])!,
  };
}

interface Building { x: number; z: number; ry: number }
interface TypeDef { w: number; h: number; d: number; floors: number; cols: number; kind: "brick" | "panel" | "beige" }

/** Балконы (по колоннам окон, как в текстуре фасада) и надстройки на крышах. */
export function BuildingDetails({ types, buildings, lowQuality }: { types: TypeDef[]; buildings: Building[][]; lowQuality: boolean }) {
  const geos = useMemo(() => {
    // балкон: плита, лицевой экран и боковые стенки
    const balcony = mergeGeometries([
      strip(new THREE.BoxGeometry(2.5, 0.14, 1.15).translate(0, 0.07, 0.575)),
      strip(new THREE.BoxGeometry(2.5, 1.0, 0.07).translate(0, 0.6, 1.12)),
      strip(new THREE.BoxGeometry(0.07, 1.0, 1.1).translate(1.22, 0.6, 0.57)),
      strip(new THREE.BoxGeometry(0.07, 1.0, 1.1).translate(-1.22, 0.6, 0.57)),
    ])!;
    const stair = strip(new THREE.BoxGeometry(4.5, 2.8, 4).translate(0, 1.4, 0));
    const unit = mergeGeometries([strip(new THREE.BoxGeometry(1.4, 0.9, 0.9).translate(0, 0.45, 0)), strip(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12).translate(0, 0.96, 0))])!;
    const canopy = mergeGeometries([strip(new THREE.BoxGeometry(3.2, 0.16, 1.6).translate(0, 3.0, 0.8)), strip(new THREE.BoxGeometry(1.8, 2.4, 0.1).translate(0, 1.2, 0.03))])!;
    return { balcony, stair, unit, canopy };
  }, []);

  const data = useMemo(() => {
    const r = rng(77);
    const balc: THREE.Matrix4[] = [];
    const balcCol: THREE.Color[] = [];
    const roof: THREE.Matrix4[] = [];
    const units: THREE.Matrix4[] = [];
    const canopies: THREE.Matrix4[] = [];
    types.forEach((t, ti) => {
      const fh = t.h / t.floors, cw = t.w / t.cols;
      buildings[ti].forEach((b) => {
        const near = Math.hypot(b.x, b.z) < (lowQuality ? 0 : 560);
        m4.compose(new THREE.Vector3(b.x, 0, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.ry, 0)), new THREE.Vector3(1, 1, 1));
        const put = (list: THREE.Matrix4[], x: number, y: number, z: number, ry: number) => {
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, ry, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          list.push(new THREE.Matrix4().multiplyMatrices(m4, dummy.matrix));
        };
        if (near && t.kind !== "beige")
          for (const side of [1, -1])
            for (let k = 0; k < t.cols; k++) {
              if (k % 4 !== 1) continue;
              const x = -t.w / 2 + (k + 0.5) * cw;
              const glazed = r() < 0.35;
              for (let f = 1; f < t.floors; f++) {
                put(balc, side * x, f * fh + 0.05, side * (t.d / 2), side > 0 ? 0 : Math.PI);
                balcCol.push(new THREE.Color(glazed ? "#dfe6ea" : t.kind === "brick" ? "#d8d2c8" : "#eceded").multiplyScalar(0.9 + r() * 0.12));
              }
            }
        // надстройка лестницы/лифта и кондиционеры на крыше
        put(roof, (r() - 0.5) * t.w * 0.5, t.h + 0.5, (r() - 0.5) * 2, 0);
        if (near) for (let i = 0; i < 3; i++) put(units, (r() - 0.5) * t.w * 0.8, t.h + 0.55, (r() - 0.5) * (t.d - 3), r() * 0.3);
        // подъезды с козырьками со стороны двора
        if (near) for (let k = 0; k < Math.max(1, Math.round(t.w / 16)); k++) put(canopies, -t.w / 2 + (k + 0.5) * (t.w / Math.max(1, Math.round(t.w / 16))), 0, -t.d / 2, Math.PI);
      });
    });
    return { balc, balcCol, roof, units, canopies };
  }, [types, buildings, lowQuality]);

  const mats = useMemo(
    () => ({
      balcony: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85 }),
      roof: new THREE.MeshStandardMaterial({ color: "#8a8580", roughness: 0.95 }),
      unit: new THREE.MeshStandardMaterial({ color: "#c9cdd1", roughness: 0.5, metalness: 0.6 }),
      canopy: new THREE.MeshStandardMaterial({ color: "#6b6f75", roughness: 0.6, metalness: 0.4 }),
    }),
    [],
  );
  return (
    <>
      <Matrices geo={geos.balcony} mat={mats.balcony} list={data.balc} colors={data.balcCol} cast />
      <Matrices geo={geos.stair} mat={mats.roof} list={data.roof} cast />
      <Matrices geo={geos.unit} mat={mats.unit} list={data.units} />
      <Matrices geo={geos.canopy} mat={mats.canopy} list={data.canopies} />
    </>
  );
}

function Matrices({ geo, mat, list, colors, cast }: { geo: THREE.BufferGeometry; mat: THREE.Material; list: THREE.Matrix4[]; colors?: THREE.Color[]; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return; // пустой список (например, балконы на слабых устройствах) — меш не создаётся
    list.forEach((x, i) => m.setMatrixAt(i, x));
    colors?.forEach((c, i) => m.setColorAt(i, c));
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [list, colors]);
  if (!list.length) return null;
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} castShadow={cast} receiveShadow raycast={() => null} />;
}

/** Машины на дорогах: едут по кольцу и проспектам по правилам правостороннего движения. */
interface Mover { kind: "ring" | "x" | "z"; lane: number; s: number; v: number; dir: number }

export function Traffic({ ring, count, body, dark, bodyMat, darkMat }: { ring: { a: number; b: number; from: number; to: number }; count: number; body: THREE.BufferGeometry; dark: THREE.BufferGeometry; bodyMat: THREE.Material; darkMat: THREE.Material }) {
  const lights = useMemo(() => carLightGeometries(), []);
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  const movers = useMemo(() => {
    const r = rng(4242);
    const out: Mover[] = [];
    // машины в каждой полосе идут с одинаковой скоростью и равным интервалом — не наезжают друг на друга
    const nRing = Math.round(count * 0.42), nAve = count - nRing;
    for (let i = 0; i < nRing; i++) {
      const inner = i % 2 === 0;
      const k = Math.floor(i / 2), n = Math.ceil(nRing / 2);
      out.push({ kind: "ring", lane: inner ? 4 : 12, s: ((k + r() * 0.4) / n) * Math.PI * 2, v: inner ? 11 : 13, dir: inner ? 1 : -1 });
    }
    // проспекты: 2 оси × 2 стороны × 4 полосы
    const lanes = [-6.4, -2.4, 2.4, 6.4];
    const per = Math.max(1, Math.floor(nAve / 16));
    for (const kind of ["x", "z"] as const)
      for (const side of [-1, 1])
        for (const lane of lanes)
          for (let k = 0; k < per; k++) {
            const span = ring.to - ring.from;
            out.push({ kind, lane, s: side * (ring.from + ((k + r() * 0.4) / per) * span), v: Math.abs(lane) > 4 ? 12 : 15, dir: 1 });
          }
    return out;
  }, [count, ring]);
  const colors = useMemo(() => {
    const r = rng(99);
    const palette = ["#f2f2f2", "#cfd2d6", "#16181b", "#8a8f96", "#7d2a24", "#e9e6dc", "#2b3a55", "#5f6a73", "#a8a29a"];
    return movers.map(() => new THREE.Color(palette[Math.floor(r() * palette.length)]));
  }, [movers]);
  useLayoutEffect(() => {
    const m = refs[0].current!;
    colors.forEach((c, i) => m.setColorAt(i, c));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [colors]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt0) => {
    const dt = Math.min(dt0, 0.1);
    movers.forEach((c, i) => {
      let x = 0, z = 0, vx = 0, vz = 0;
      if (c.kind === "ring") {
        const a = ring.a + c.lane, b = ring.b + c.lane;
        const sp = Math.hypot(a * Math.sin(c.s), b * Math.cos(c.s));
        c.s += (c.dir * c.v * dt) / sp;
        x = a * Math.cos(c.s);
        z = b * Math.sin(c.s);
        vx = -a * Math.sin(c.s) * c.dir;
        vz = b * Math.cos(c.s) * c.dir;
      } else {
        // справа по ходу: на оси x полосы z>0 едут к +x; на оси z полосы x<0 едут к +z
        const fwd = c.kind === "x" ? (c.lane > 0 ? 1 : -1) : c.lane < 0 ? 1 : -1;
        let s = c.s + fwd * c.v * dt;
        const side = Math.sign(s) || 1;
        let a = Math.abs(s);
        if (a > ring.to) a = ring.from;
        else if (a < ring.from) a = ring.to;
        s = side * a;
        c.s = s;
        if (c.kind === "x") {
          x = s;
          z = c.lane;
          vx = fwd;
        } else {
          x = c.lane;
          z = s;
          vz = fwd;
        }
      }
      dummy.position.set(x, 0.03, z);
      dummy.rotation.set(0, Math.atan2(-vx, -vz), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      for (const ref of refs) ref.current?.setMatrixAt(i, dummy.matrix);
    });
    for (const ref of refs) {
      const m = ref.current;
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh ref={refs[0]} args={[body, bodyMat, movers.length]} castShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={refs[1]} args={[dark, darkMat, movers.length]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={refs[2]} args={[lights.head, CITY_FX.head, movers.length]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={refs[3]} args={[lights.tail, CITY_FX.tail, movers.length]} frustumCulled={false} raycast={() => null} />
    </>
  );
}

/** Световые пятна фонарей на асфальте и плитке (видны вечером и ночью). */
export function LightPools({ lamps }: { lamps: { x: number; z: number; ry: number }[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,214,160,1)");
    grd.addColorStop(0.35, "rgba(255,200,140,0.55)");
    grd.addColorStop(1, "rgba(255,190,120,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useLayoutEffect(() => {
    CITY_FX.pool.map = tex;
    CITY_FX.pool.needsUpdate = true;
    const m = ref.current!;
    lamps.forEach((l, i) => {
      // пятно под плафоном (плафон вынесен на 1.45 м вперёд от опоры)
      dummy.position.set(l.x + Math.sin(l.ry) * 1.45, 0.09, l.z + Math.cos(l.ry) * 1.45);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [lamps, tex]);
  return (
    <instancedMesh ref={ref} args={[undefined, CITY_FX.pool, lamps.length]} raycast={() => null} renderOrder={2}>
      <planeGeometry args={[16, 16]} />
    </instancedMesh>
  );
}

/** Крона дерева: неровная поверхность из нескольких объёмов, внизу темнее (самозатенение). */
/** Крона дерева из шести «облаков» листвы. detail 2 — для высокого качества, 1 — для среднего и низкого (в 2,25 раза меньше треугольников). */
export function treeCrown(detail = 2) {
  const lobes = [
    [0, 4.7, 0, 2.3],
    [1.1, 4.0, 0.5, 1.6],
    [-0.9, 4.1, -0.6, 1.7],
    [0.3, 5.9, -0.3, 1.5],
    [-0.4, 5.2, 1.0, 1.3],
    [0.8, 5.0, -1.0, 1.3],
  ];
  const parts = lobes.map(([x, y, z, r], li) => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = 1 + 0.16 * Math.sin(vx * 3.1 + li) * Math.sin(vy * 2.7 + 1.3) * Math.sin(vz * 3.4 + li * 2) + 0.07 * Math.sin(vx * 9 + vz * 7);
      p.setXYZ(i, vx * n + x, vy * n + y, vz * n + z);
    }
    g.computeVertexNormals();
    return strip(g);
  });
  const g = mergeGeometries(parts)!;
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.clamp(0.55 + (p.getY(i) - 3) * 0.18, 0.5, 1.12);
    col.set([k, k, k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
