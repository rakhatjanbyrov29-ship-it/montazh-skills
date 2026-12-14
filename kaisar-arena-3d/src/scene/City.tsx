import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SHELL } from "./layout";
import { MAT } from "./materials";
import { buildingTextures, pavingPBR, rng, surfacePBR } from "./textures";

// Окружение по фото: площадь из серой плитки с газонами и фонарями вокруг овала,
// кольцевая дорога, парковки, кварталы 5-этажных кирпичных домов и светлых панельных домов,
// проспекты с деревьями, вдали — Сырдарья.

const dummy = new THREE.Object3D();

function ellipseRing(a1: number, b1: number, a2: number, b2: number, uvScale = 1) {
  const sh = new THREE.Shape();
  sh.absellipse(0, 0, a2, b2, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, a1, b1, 0, Math.PI * 2, true, 0);
  sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh, 160);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
  g.rotateX(-Math.PI / 2);
  return g;
}

interface Placed { x: number; z: number; ry: number; sx?: number; sy?: number; sz?: number; y?: number }

function Instanced({ geo, mat, items, cast = false, colors }: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; items: Placed[]; cast?: boolean; colors?: THREE.Color[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y ?? 0, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    colors?.forEach((c, i) => m.setColorAt(i, c));
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items, colors]);
  return <instancedMesh ref={ref} args={[geo, mat as THREE.Material, items.length]} castShadow={cast} receiveShadow />;
}

const PLAZA = { a: 150, b: 128 };
const ROAD = 16;

export const cityMaterials: THREE.MeshStandardMaterial[] = [];

const TYPES = [
  { w: 62, h: 15.5, d: 12, floors: 5, cols: 20, kind: "brick" as const },
  { w: 40, h: 15.5, d: 12, floors: 5, cols: 13, kind: "brick" as const },
  { w: 48, h: 15.5, d: 12, floors: 5, cols: 16, kind: "panel" as const },
  { w: 26, h: 27.5, d: 18, floors: 9, cols: 8, kind: "panel" as const },
  { w: 30, h: 9.5, d: 14, floors: 3, cols: 9, kind: "beige" as const },
];

/** Легковой автомобиль: кузов по силуэту (окрашивается) + стёкла и колёса (тёмные). */
function carGeometries() {
  const side = new THREE.Shape();
  side.moveTo(-2.2, 0.32);
  side.lineTo(2.15, 0.32);
  side.quadraticCurveTo(2.3, 0.35, 2.28, 0.62);
  side.lineTo(2.1, 0.82);
  side.lineTo(1.0, 0.92);
  side.lineTo(0.45, 1.42);
  side.lineTo(-1.15, 1.44);
  side.lineTo(-1.85, 0.98);
  side.lineTo(-2.22, 0.9);
  side.lineTo(-2.25, 0.5);
  side.closePath();
  const body = new THREE.ExtrudeGeometry(side, { depth: 1.72, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 4 });
  body.translate(0, 0, -0.86);
  body.rotateY(Math.PI / 2);
  const win = new THREE.Shape();
  win.moveTo(0.92, 0.95);
  win.lineTo(0.42, 1.36);
  win.lineTo(-1.1, 1.38);
  win.lineTo(-1.72, 0.99);
  win.closePath();
  const glass = new THREE.ExtrudeGeometry(win, { depth: 1.88, bevelEnabled: false });
  glass.translate(0, 0, -0.94);
  glass.rotateY(Math.PI / 2);
  const wheels = [
    [-1.4, 0.8],
    [1.35, 0.8],
    [-1.4, -0.8],
    [1.35, -0.8],
  ].map(([x, z]) => {
    const w = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
    w.rotateZ(Math.PI / 2);
    w.translate(z, 0.33, x);
    return w;
  });
  const strip = (g: THREE.BufferGeometry) => {
    const o = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(o.attributes)) if (!["position", "normal"].includes(k)) o.deleteAttribute(k);
    return o;
  };
  return { body: strip(body), dark: mergeGeometries([glass, ...wheels].map(strip))! };
}

/** Дерево: крона из нескольких «облаков». */
function treeGeometry() {
  const parts = [
    [0, 4.6, 0, 2.2],
    [0.9, 3.9, 0.4, 1.6],
    [-0.8, 4.0, -0.5, 1.7],
    [0.2, 5.6, -0.2, 1.5],
  ].map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.translate(x, y, z);
    return g;
  });
  return mergeGeometries(parts)!;
}

export function City() {
  const data = useMemo(() => {
    const r = rng(20251214);
    const buildings: Placed[][] = TYPES.map(() => []);
    const inPlaza = (x: number, z: number, m = 0) => (x / (PLAZA.a + 40 + m)) ** 2 + (z / (PLAZA.b + 40 + m)) ** 2 < 1;
    for (let gx = -780; gx <= 780; gx += 95)
      for (let gz = -440; gz <= 780; gz += 80) {
        if (Math.abs(gz) < 30 || Math.abs(gx) < 30) continue; // проспекты
        const x = gx + (r() - 0.5) * 14, z = gz + (r() - 0.5) * 10;
        if (inPlaza(x, z, 40)) continue;
        if (Math.abs(x) > 150 && Math.abs(x) < 250 && Math.abs(z) < 100) continue; // парковки
        if (Math.hypot(x, z) > 840) continue;
        const roll = r();
        const type = roll < 0.4 ? 0 : roll < 0.62 ? 1 : roll < 0.8 ? 2 : roll < 0.9 ? 3 : 4;
        const ry = r() < 0.75 ? 0 : Math.PI / 2;
        buildings[type].push({ x, z, ry });
        if (type !== 3 && r() < 0.6) buildings[type === 0 ? 1 : type].push({ x: x + (ry ? 30 : 0), z: z + (ry ? 0 : 30), ry: ry ? 0 : Math.PI / 2 });
      }
    // парковки с машинами (восток и запад от площади, как на фото)
    const cars: Placed[] = [];
    const carColors: THREE.Color[] = [];
    const palette = ["#f2f2f2", "#cfd2d6", "#16181b", "#8a8f96", "#7d2a24", "#e9e6dc", "#2b3a55", "#5f6a73", "#a8a29a"];
    const col = () => new THREE.Color(palette[Math.floor(r() * palette.length)]);
    const stalls: Placed[] = [];
    for (const side of [-1, 1])
      for (let row = 0; row < 6; row++)
        for (let k = 0; k < 30; k++) {
          const x = side * (176 + row * 9 + (row % 2 ? -1.2 : 1.2)), z = -78 + k * 5.4;
          stalls.push({ x, z: z - 2.7, ry: Math.PI / 2, y: 0.045 });
          if (r() < 0.26) continue;
          cars.push({ x, z, ry: (row % 2 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.06, y: 0.03 });
          carColors.push(col());
        }
    // машины на дорогах
    for (let k = 0; k < 140; k++) {
      const t = r() * Math.PI * 2;
      if (r() < 0.45) {
        const lane = r() < 0.5 ? 4 : 12;
        cars.push({ x: (PLAZA.a + lane) * Math.cos(t), z: (PLAZA.b + lane) * Math.sin(t), ry: -t + (lane === 4 ? 0 : Math.PI), y: 0.03 });
      } else {
        const sgn = r() < 0.5 ? -1 : 1;
        const lane = (r() < 0.5 ? -1 : 1) * (r() < 0.5 ? 2.4 : 6.4);
        if (r() < 0.5) cars.push({ x: sgn * (PLAZA.a + 24 + r() * 560), z: lane, ry: lane > 0 ? -Math.PI / 2 : Math.PI / 2, y: 0.02 });
        else cars.push({ x: lane, z: sgn * (PLAZA.b + 24 + r() * 420), ry: lane > 0 ? Math.PI : 0, y: 0.02 });
      }
      carColors.push(col());
    }
    // газоны и фонари на площади
    const lawns: Placed[] = [];
    const lamps: Placed[] = [];
    const N = 44;
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * Math.PI * 2;
      if (Math.abs(Math.sin(t * 2)) < 0.14) continue; // входы по осям
      lawns.push({ x: (SHELL.a + 22) * Math.cos(t) * 1.04, z: (SHELL.b + 22) * Math.sin(t) * 1.06, ry: -t + Math.PI / 2, y: 0.02 });
    }
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      lamps.push({ x: (SHELL.a + 9) * Math.cos(t), z: (SHELL.b + 9) * Math.sin(t), ry: -t });
      lamps.push({ x: (PLAZA.a - 3) * Math.cos(t), z: (PLAZA.b - 3) * Math.sin(t), ry: -t + Math.PI });
    }
    for (let s = PLAZA.a + 30; s <= 760; s += 32)
      for (const sg of [-1, 1]) {
        lamps.push({ x: sg * s, z: 10.5, ry: Math.PI }, { x: sg * s, z: -10.5, ry: 0 });
        lamps.push({ x: 10.5, z: sg * s * 0.62, ry: -Math.PI / 2 }, { x: -10.5, z: sg * s * 0.62, ry: Math.PI / 2 });
      }
    // деревья вдоль проспектов и на газонах площади
    const trees: Placed[] = [];
    const treeColors: THREE.Color[] = [];
    const tc = () => new THREE.Color().setHSL(0.22 + r() * 0.06, 0.3 + r() * 0.15, 0.22 + r() * 0.08);
    for (let s = PLAZA.a + 26; s <= 760; s += 12)
      for (const sg of [-1, 1]) {
        const k = 0.8 + r() * 0.45;
        trees.push({ x: sg * s, z: 16.5, ry: r() * 6, sx: k, sy: k, sz: k }, { x: sg * s, z: -16.5, ry: r() * 6, sx: k, sy: k, sz: k });
        if (s * 0.62 > PLAZA.b + 26) trees.push({ x: 16.5, z: sg * s * 0.62, ry: r() * 6, sx: k, sy: k, sz: k }, { x: -16.5, z: sg * s * 0.62, ry: r() * 6, sx: k, sy: k, sz: k });
      }
    lawns.forEach((l) => {
      const k = 0.7 + r() * 0.3;
      trees.push({ x: l.x, z: l.z, ry: r() * 6, sx: k, sy: k, sz: k });
    });
    trees.forEach(() => treeColors.push(tc()));
    // разметка кольца и проспектов (пунктир)
    const dashes: Placed[] = [];
    for (let i = 0; i < 260; i++) {
      const t = (i / 260) * Math.PI * 2;
      const a = PLAZA.a + ROAD / 2, b = PLAZA.b + ROAD / 2;
      dashes.push({ x: a * Math.cos(t), z: b * Math.sin(t), ry: Math.atan2(a * Math.sin(t), -b * Math.cos(t)) + Math.PI / 2, y: 0.045 });
    }
    for (let s = PLAZA.a + 22; s <= 900; s += 9)
      for (const sg of [-1, 1]) {
        dashes.push({ x: sg * s, z: 0, ry: Math.PI / 2, y: 0.045 });
        if (s * 0.62 > PLAZA.b + 22) dashes.push({ x: 0, z: sg * s * 0.62, ry: 0, y: 0.045 });
      }
    return { buildings, cars, carColors, lawns, lamps, trees, treeColors, dashes, stalls };
  }, []);

  const typeMeshes = useMemo(
    () =>
      TYPES.map((t, i) => {
        const g = new THREE.BoxGeometry(t.w, t.h, t.d);
        g.translate(0, t.h / 2, 0);
        const tx = buildingTextures(t.kind, t.floors, t.cols, 7 + i * 13);
        const side = new THREE.MeshStandardMaterial({ map: tx.map, roughnessMap: tx.roughnessMap, emissiveMap: tx.emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 1, metalness: 0.05 });
        const roof = new THREE.MeshStandardMaterial({ color: "#5e5a56", roughness: 0.95 });
        cityMaterials.push(side);
        // порядок граней BoxGeometry: +x, -x, +y, -y, +z, -z. Торцы — глухие стены.
        const end = new THREE.MeshStandardMaterial({ color: t.kind === "brick" ? "#a9654a" : t.kind === "beige" ? "#c4a985" : "#dcdde0", roughness: 0.95 });
        const cornice = new THREE.BoxGeometry(t.w + 0.5, 0.7, t.d + 0.5);
        cornice.translate(0, t.h + 0.2, 0);
        return { g, mats: [end, end, roof, roof, side, side], cornice };
      }),
    [],
  );

  const car = useMemo(() => carGeometries(), []);
  const carMat = useMemo(() => new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.15 }), []);
  const carDark = useMemo(() => new THREE.MeshStandardMaterial({ color: "#14181c", roughness: 0.2, metalness: 0.6 }), []);

  const geos = useMemo(() => {
    const lawn = new THREE.BoxGeometry(15, 0.14, 9);
    const pole = new THREE.CylinderGeometry(0.09, 0.14, 9, 8);
    pole.translate(0, 4.5, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6);
    arm.translate(0, 8.9, 0.75);
    const lampPole = mergeGeometries([pole.toNonIndexed(), arm.toNonIndexed()])!;
    const lampHead = new THREE.BoxGeometry(0.35, 0.14, 0.7);
    lampHead.translate(0, 8.85, 1.45);
    const trunk = new THREE.CylinderGeometry(0.16, 0.24, 3.2, 6);
    trunk.translate(0, 1.6, 0);
    const dash = new THREE.BoxGeometry(0.18, 0.02, 3);
    const stall = new THREE.BoxGeometry(0.12, 0.02, 5.2);
    return { lawn, lampPole, lampHead, tree: treeGeometry(), trunk, dash, stall };
  }, []);
  const treeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95 }), []);
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#56443a", roughness: 1 }), []);

  const surf = useMemo(() => {
    const paving = pavingPBR();
    for (const t of [paving.map, paving.normalMap]) t.repeat.set(1 / 4, 1 / 4);
    const ground = surfacePBR("#8e8473", 0.45, 41, 1.2, 512, 0.08);
    for (const t of [ground.map, ground.normalMap]) t.repeat.set(160, 160);
    const lawn = surfacePBR("#5a7f36", 0.9, 51, 2.5, 256, 0.25);
    for (const t of [lawn.map, lawn.normalMap]) t.repeat.set(3, 2);
    const asphalt = (rx: number, ry: number) => {
      const m = MAT.asphalt.clone();
      m.map = MAT.asphalt.map!.clone();
      m.normalMap = MAT.asphalt.normalMap!.clone();
      m.map.repeat.set(rx, ry);
      m.normalMap.repeat.set(rx, ry);
      return m;
    };
    const sidewalk = new THREE.MeshStandardMaterial({ map: paving.map.clone(), normalMap: paving.normalMap.clone(), roughness: 0.9 });
    sidewalk.map!.repeat.set(225, 1.5);
    sidewalk.normalMap!.repeat.set(225, 1.5);
    return {
      paving: new THREE.MeshStandardMaterial({ map: paving.map, normalMap: paving.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.85 }),
      ground: new THREE.MeshStandardMaterial({ map: ground.map, normalMap: ground.normalMap, roughness: 1 }),
      lawn: new THREE.MeshStandardMaterial({ map: lawn.map, normalMap: lawn.normalMap, roughness: 1 }),
      asphaltRing: asphalt(1 / 10, 1 / 10),
      asphaltLong: asphalt(90, 2),
      asphaltPark: asphalt(6, 17),
      sidewalk,
    };
  }, []);

  const plaza = useMemo(() => ellipseRing(SHELL.a - 1, SHELL.b - 1, PLAZA.a, PLAZA.b), []);
  const ringRoad = useMemo(() => ellipseRing(PLAZA.a, PLAZA.b, PLAZA.a + ROAD, PLAZA.b + ROAD), []);
  const curbs = useMemo(() => [ellipseRing(PLAZA.a - 0.5, PLAZA.b - 0.5, PLAZA.a, PLAZA.b), ellipseRing(PLAZA.a + ROAD, PLAZA.b + ROAD, PLAZA.a + ROAD + 0.5, PLAZA.b + ROAD + 0.5)], []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow material={surf.ground}>
        <planeGeometry args={[6000, 6000]} />
      </mesh>
      <mesh geometry={plaza} position={[0, 0.02, 0]} material={surf.paving} receiveShadow />
      <mesh geometry={ringRoad} position={[0, 0.03, 0]} material={surf.asphaltRing} receiveShadow />
      {curbs.map((g, i) => (
        <mesh key={i} geometry={g} position={[0, 0.1, 0]} material={MAT.curb} receiveShadow />
      ))}
      {/* проспекты с тротуарами */}
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ry) => {
        const r0 = (ry === 0 || ry === Math.PI ? PLAZA.a : PLAZA.b) + ROAD - 2;
        const len = 900;
        return (
          <group key={ry} rotation={[0, ry, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[r0 + len / 2, 0.025, 0]} material={surf.asphaltLong} receiveShadow>
              <planeGeometry args={[len, 18]} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[r0 + 2 + len / 2, 0.06, s * 12]} material={surf.sidewalk} receiveShadow>
                <planeGeometry args={[len, 6]} />
              </mesh>
            ))}
          </group>
        );
      })}
      {/* парковки */}
      {[-1, 1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[s * 198, 0.035, 0]} material={surf.asphaltPark} receiveShadow>
          <planeGeometry args={[62, 172]} />
        </mesh>
      ))}
      <Instanced geo={geos.stall} mat={MAT.marking} items={data.stalls} />
      <Instanced geo={geos.dash} mat={MAT.marking} items={data.dashes} />
      {/* Сырдарья */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -620]}>
        <planeGeometry args={[6000, 160]} />
        <meshPhysicalMaterial color="#3e6a7f" roughness={0.08} metalness={0.1} envMapIntensity={1.4} />
      </mesh>
      {typeMeshes.map((t, i) => (
        <group key={i}>
          <Instanced geo={t.g} mat={t.mats} items={data.buildings[i]} cast />
          <Instanced geo={t.cornice} mat={MAT.concrete} items={data.buildings[i]} />
        </group>
      ))}
      <Instanced geo={car.body} mat={carMat} items={data.cars} colors={data.carColors} cast />
      <Instanced geo={car.dark} mat={carDark} items={data.cars} />
      <Instanced geo={geos.lawn} mat={surf.lawn} items={data.lawns} />
      <Instanced geo={geos.lampPole} mat={MAT.darkSteel} items={data.lamps} />
      <Instanced geo={geos.lampHead} mat={MAT.lampHead} items={data.lamps} />
      <Instanced geo={geos.tree} mat={treeMat} items={data.trees} colors={data.treeColors} cast />
      <Instanced geo={geos.trunk} mat={trunkMat} items={data.trees} />
    </group>
  );
}
